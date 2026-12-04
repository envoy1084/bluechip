import { NotFound } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schedule from "effect/Schedule"
import { agentNamesConsumer } from "../../src/modules/names/AgentNamesConsumer.ts"
import { NameRecord, NameRegistry } from "../../src/modules/names/NameRegistry.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { RecordedModel } from "../utils/RecordedModel.ts"
import { TestAssistant } from "../utils/TestAssistant.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

const recorded = RecordedModel.layer

// Names live in memory; agents lock on the worker's devnet, so every hash is the chain's own.
layer(
  Layer.mergeAll(TestUsers.layer, TestAssistant.layer, recorded).pipe(
    Layer.provideMerge(TestServer("cluster_e2e_public_agents", { models: recorded }))
  ),
  {
    // Locks land in the background on the real clock: each wait polls until the agent settles.
    excludeTestServices: true,
    timeout: "90 seconds"
  }
)("public agents", (it) => {
  describe("a named agent", () => {
    it.effect("public by default: its rules shown, its spec served and hashing to Base's terms; private again", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `pub${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Momentum" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        yield* (yield* EventConsumers).drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )
        const label = `momentum.${handle}`

        const profile = yield* user.client.public.agentProfile({ params: { label } })
        const spec = yield* user.client.public.agentSpec({ params: { label } })
        yield* user.client.names.setAgentPublic({ params: { id: lock.agent.id }, payload: { on: false } })
        const hidden = yield* user.client.public.agentProfile({ params: { label } })
        const refused = yield* user.client.public.agentSpec({ params: { label } }).pipe(Effect.flip)
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["AgentUnpublished"], limit: 10 })

        assert.deepStrictEqual(
          [profile.public, profile.specVerified, profile.check.status, profile.can.length > 0],
          [true, true, "verified", true]
        )
        assert.deepStrictEqual(spec.spec.policies.map((entry) => entry.id).includes("trade"), true)
        assert.deepStrictEqual([hidden.public, hidden.can], [false, []])
        assert.deepStrictEqual([refused, told.length], [new NotFound({ resource: "agent", id: label }), 1])
      }))
  })

  describe("copying", () => {
    it.effect("another account copies it by name: verified, locked with the same terms, told as a copy", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [owner, copier] = [yield* users.make, yield* users.make]
        const [ownerHandle, copierHandle] = [
          `orig${crypto.randomUUID().slice(0, 8)}`,
          `copy${crypto.randomUUID().slice(0, 8)}`
        ]
        yield* owner.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: ownerHandle }
        })
        yield* copier.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: copierHandle }
        })
        const lock = yield* owner.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Steady" as never, template: null, spec: nvdaAgent }
        })
        yield* owner.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: owner.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* owner.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        const consumers = yield* EventConsumers
        yield* consumers.drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(owner.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )

        const preview = yield* copier.client.names.copyPreview({ payload: { name: `steady.${ownerHandle}.bchip.eth` } })
        const copy = yield* copier.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Steady copy" as never,
            template: preview.template,
            spec: preview.spec,
            copiedFrom: preview.from
          }
        })
        yield* copier.client.agents.confirm({
          params: { id: copy.id },
          payload: { credential: copier.passkey.assert(copy.options["challenge"] as string) }
        })
        yield* copier.client.agents.agent({ params: { id: copy.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        yield* consumers.drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(copier.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[copy.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )
        const original = yield* owner.client.public.agentProfile({ params: { label: `steady.${ownerHandle}` } })
        const copied = yield* copier.client.public.agentProfile({ params: { label: `steady-copy.${copierHandle}` } })
        const told = yield* (yield* EventLog).read({ userId: copier.id, types: ["AgentCopied"], limit: 10 })

        assert.deepStrictEqual([preview.verified, preview.from, preview.changes], [
          true,
          `steady.${ownerHandle}.bchip.eth`,
          []
        ])
        assert.deepStrictEqual([copied.check.status, copied.terms], ["verified", original.terms])
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "AgentCopied" && event.from), [
          `steady.${ownerHandle}.bchip.eth`
        ])
      }))

    it.effect("404: a published spec that doesn't match its terms can't be copied", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [owner, copier] = [yield* users.make, yield* users.make]
        const handle = `bad${crypto.randomUUID().slice(0, 8)}`
        yield* owner.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* owner.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Shady" as never, template: null, spec: nvdaAgent }
        })
        yield* owner.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: owner.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* owner.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        yield* (yield* EventConsumers).drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(owner.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )
        const registry = yield* NameRegistry
        const label = `shady.${handle}`
        const record = Option.getOrThrow(yield* registry.get(label))
        yield* registry.put(
          new NameRecord({ ...record, texts: { ...record.texts, "bluechip.terms": `0x${"00".repeat(32)}` } })
        )

        const refused = yield* copier.client.names.copyPreview({ payload: { name: label } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NotFound({ resource: "agent", id: label }))
      }))
  })

  describe("POST /api/assistant/run: copyAgent", () => {
    it.effect("copy a public agent by name: a draft agent card with its rules", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [owner, user] = [yield* users.make, yield* users.make]
        const handle = `asst${crypto.randomUUID().slice(0, 8)}`
        yield* owner.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* owner.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Picker" as never, template: null, spec: nvdaAgent }
        })
        yield* owner.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: owner.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* owner.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        yield* (yield* EventConsumers).drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(owner.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )
        const to = `Copy picker.${handle}`
        yield* (yield* RecordedModel).record({
          to,
          rounds: [[{ call: "copyAgent", params: { name: `picker.${handle}` } }], [{ text: "Lock it to start." }]]
        })
        const assistant = yield* TestAssistant
        const conversation = yield* assistant.start(user)

        const run = yield* assistant.ask(user, conversation.id, to)
        const card = run.cards.find((card) => card._tag === "DraftAgent")

        assert.deepStrictEqual(card?._tag === "DraftAgent" && [card.agent.name, card.agent.status], [
          "Picker (copy)",
          "draft"
        ])
      }))
  })
})
