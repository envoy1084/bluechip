import { Forbidden } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { AgentNames } from "../../src/modules/names/AgentNames.ts"
import { agentNamesConsumer } from "../../src/modules/names/AgentNamesConsumer.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// The local chain has no ERC-8004 registry, so listing itself is covered by Base's fork test; here a listing's
// reference is set on the agent's name as the listing would, and the profile and the registration file read it.
const REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_erc8004"))), {
  // Locks land in the background on the real clock: each wait polls until the agent settles.
  excludeTestServices: true,
  timeout: "60 seconds"
})("ERC-8004", (it) => {
  describe("a public named agent", () => {
    it.effect("unlisted, then listed: its registration file and profile follow, and ENSIP-25 goes with public", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `list${crypto.randomUUID().slice(0, 8)}`
        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Lister" as never, template: null, spec: nvdaAgent }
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
        const seed = `${user.account.toLowerCase()}-${lock.agent.lane}`
        const label = `lister.${handle}`

        const unlisted = yield* user.client.public.erc8004Registration({ params: { seed } })
        yield* (yield* AgentNames).sync(lock.agent.id, { create: false, listing: `eip155:8453:${REGISTRY}:42` })
        const listed = yield* user.client.public.erc8004Registration({ params: { seed } })
        const profile = yield* user.client.public.agentProfile({ params: { label } })
        yield* user.client.names.setAgentPublic({ params: { id: lock.agent.id }, payload: { on: false } })
        const hidden = yield* user.client.public.agentProfile({ params: { label } })

        assert.deepStrictEqual(
          [unlisted.name, unlisted.active, unlisted.registrations, unlisted.services.map((service) => service.name)],
          [`${label}.bchip.eth`, false, [], ["web", "ENS"]]
        )
        assert.deepStrictEqual([listed.active, listed.registrations], [true, [{
          agentId: 42,
          agentRegistry: `eip155:8453:${REGISTRY}`
        }]])
        assert.deepStrictEqual(
          [profile.erc8004?.agentId, profile.erc8004?.ensip25, hidden.erc8004?.ensip25, hidden.erc8004?.active],
          ["42", true, false, false]
        )
      }))

    it.effect("403: listing where the network has no registry (the local chain)", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const draft = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Draft" as never, template: null, spec: nvdaAgent }
        })

        const refused = yield* user.client.names.prepareListing({
          params: { id: draft.agent.id },
          payload: { requestId: RequestId.make(crypto.randomUUID()) }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Forbidden())
      }))
  })
})
