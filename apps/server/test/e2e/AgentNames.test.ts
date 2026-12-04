import { NotFound } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { NameRefused } from "@bluechip/domain/names/Name"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schedule from "effect/Schedule"
import { agentNamesConsumer } from "../../src/modules/names/AgentNamesConsumer.ts"
import { NameRecord, NameRegistry } from "../../src/modules/names/NameRegistry.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Names live in memory here; the chain is the worker's devnet, so the check reads Base's answer for real.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_agent_names"))), {
  // The lock lands in the background on the real clock: each wait polls until the agent settles.
  excludeTestServices: true,
  timeout: "60 seconds"
})("agents' names", (it) => {
  describe("a locked agent of an account with a name", () => {
    it.effect("named after its lock, its records checked against Base, off and on again", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `owner${crypto.randomUUID().slice(0, 8)}`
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
        const consumers = yield* EventConsumers
        yield* consumers.drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )

        const named = yield* user.client.names.agentNames()
        const label = `momentum.${handle}`
        const profile = yield* user.client.public.agentProfile({ params: { label } })
        yield* user.client.names.setAgentName({ params: { id: lock.agent.id }, payload: { on: false } })
        const off = yield* user.client.names.agentNames()
        yield* consumers.drain(agentNamesConsumer)
        const stillOff = yield* user.client.names.agentNames()
        const on = yield* user.client.names.setAgentName({ params: { id: lock.agent.id }, payload: { on: true } })

        assert.deepStrictEqual(named.names, { [lock.agent.id]: `${label}.bchip.eth` })
        assert.deepStrictEqual(
          [profile.check, profile.accountName, profile.account.toLowerCase(), profile.status, profile.rules],
          [{ status: "verified", mismatch: null }, `${handle}.bchip.eth`, user.account.toLowerCase(), "active", "v0"]
        )
        assert.match(profile.sessionKey, /^0x[0-9a-fA-F]{40}$/)
        assert.deepStrictEqual([off.names, stillOff.names, on.name], [{}, {}, `${label}.bchip.eth`])
      }))

    it.effect("a label chosen at creation: its name, instead of one made from its name", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `chose${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Momentum" as never,
            template: null,
            spec: nvdaAgent,
            nameLabel: "Fast-Mover"
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({ until: (agent) => agent.status === "active", schedule: Schedule.spaced("250 millis") })
        )
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )

        const named = yield* user.client.names.agentNames()

        assert.deepStrictEqual(named.names, { [lock.agent.id]: `fast-mover.${handle}.bchip.eth` })
      }))

    it.effect("renamed any time: the name moves, its profile with it, and the old one is gone", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `move${crypto.randomUUID().slice(0, 8)}`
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
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )

        const renamed = yield* user.client.names.renameAgent({
          params: { id: lock.agent.id },
          payload: { label: "Steady" }
        })
        const again = yield* user.client.names.renameAgent({
          params: { id: lock.agent.id },
          payload: { label: "fast-mover" }
        })
        const profile = yield* user.client.public.agentProfile({ params: { label: `fast-mover.${handle}` } })
        const old = yield* user.client.public.agentProfile({ params: { label: `momentum.${handle}` } }).pipe(
          Effect.flip
        )

        assert.deepStrictEqual([renamed.name, again.name], [
          `steady.${handle}.bchip.eth`,
          `fast-mover.${handle}.bchip.eth`
        ])
        assert.strictEqual(profile.check.status, "verified")
        assert.instanceOf(old, NotFound)
      }))

    it.effect("422: a chosen label that reads as staff, and nothing made", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `staff${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })

        const refused = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Helper" as never,
            template: null,
            spec: nvdaAgent,
            nameLabel: "official-support"
          }
        }).pipe(Effect.flip)
        const agents = yield* user.client.agents.list()

        assert.deepStrictEqual(refused, new NameRefused({ reason: "reserved", nextChangeAt: null }))
        assert.strictEqual(agents.length, 0)
      }))

    it.effect("a record that disagrees with Base: mismatch, naming it", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `tamper${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Steady" as never, template: null, spec: nvdaAgent }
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
        const registry = yield* NameRegistry
        const label = `steady.${handle}`
        const record = Option.getOrThrow(yield* registry.get(label))
        yield* registry.put(
          new NameRecord({ ...record, texts: { ...record.texts, "bluechip.terms": `0x${"00".repeat(32)}` } })
        )

        const profile = yield* user.client.public.agentProfile({ params: { label } })

        assert.deepStrictEqual(profile.check, { status: "mismatch", mismatch: "terms" })
      }))

    it.effect("the account's name released: its agents' names go too", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `gone${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Watcher" as never,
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
        const consumers = yield* EventConsumers
        yield* consumers.drain(agentNamesConsumer)
        // Every test server drains the same consumer group over one database: drain until this name is written.
        yield* (yield* EventConsumers).drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => named.names[lock.agent.id] !== undefined,
            schedule: Schedule.spaced("250 millis")
          })
        )

        yield* user.client.names.release({ payload: { requestId: RequestId.make(crypto.randomUUID()) } })
        yield* consumers.drain(agentNamesConsumer)
        const names = yield* consumers.drain(agentNamesConsumer).pipe(
          Effect.andThen(user.client.names.agentNames()),
          Effect.repeat({
            until: (named) => Object.keys(named.names).length === 0,
            schedule: Schedule.spaced("250 millis")
          })
        )
        const profile = yield* user.client.public.agentProfile({ params: { label: `watcher.${handle}` } }).pipe(
          Effect.flip
        )

        assert.deepStrictEqual([names.names, profile], [
          {},
          new NotFound({ resource: "agent", id: `watcher.${handle}` })
        ])
      }))
  })

  describe("POST /api/names/agents/:id", () => {
    it.effect("404: turning a name on without an account name", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const draft = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Draft" as never, template: null, spec: nvdaAgent }
        })

        const refused = yield* user.client.names.setAgentName({
          params: { id: draft.agent.id },
          payload: { on: true }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NotFound({ resource: "name", id: user.id }))
      }))
  })
})
