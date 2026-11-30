import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { configOf } from "@bluechip/domain/policies/Policy"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_agent_sessions"))), {
  excludeTestServices: true, // Owner operations land on the devnet on the real clock.
  timeout: "60 seconds"
})("an agent's sessions", (it) => {
  describe("POST /api/agents/:id/sessions and /renew", () => {
    it.effect("locked, then changed to a $100 largest trade, then renewed: each lands once, the agent active throughout", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Changer" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        const id = lock.agent.id
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        const settled = user.client.agents.agent({ params: { id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active" && agent.pendingSpec === null,
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        const locked = yield* settled

        const smaller = new AgentSpec({
          policies: nvdaAgent.policies.map((entry) =>
            entry.id === "tradeSize"
              ? { ...entry, config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(1_000_000n) } }
              : entry
          ) as never
        })
        const change = yield* user.client.agents.change({
          params: { id },
          payload: { requestId: crypto.randomUUID() as never, spec: smaller }
        })
        yield* user.client.agents.confirm({
          params: { id: change.id },
          payload: { credential: user.passkey.assert(change.options["challenge"] as string) }
        })
        const changed = yield* settled

        const renewal = yield* user.client.agents.renew({
          params: { id },
          payload: { requestId: crypto.randomUUID() as never }
        })
        yield* user.client.agents.confirm({
          params: { id: renewal.id },
          payload: { credential: user.passkey.assert(renewal.options["challenge"] as string) }
        })
        const renewed = yield* settled
        const told = yield* (yield* EventLog).read({
          userId: user.id,
          types: ["AgentLocked", "AgentChanged", "AgentRenewed"],
          limit: 10
        })

        assert.deepStrictEqual(
          [locked.status, configOf(changed.spec.policies, tradeSize)?.maxPerTrade, renewed.status],
          ["active", 100_000_000n, "active"]
        )
        // Each landed once, with the change tighter than the lock.
        assert.deepStrictEqual(
          told.map(({ event }) => event._tag === "AgentChanged" ? [event._tag, event.looser] : [event._tag]),
          [["AgentLocked"], ["AgentChanged", false], ["AgentRenewed"]]
        )
      }))
  })
})
