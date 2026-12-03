import { agentKey } from "@bluechip/chain/policies/Session"
import { readSpent } from "@bluechip/chain/policies/Usage"
import { Devnet } from "@bluechip/devnet/Devnet"
import type { IntentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestContracts } from "../utils/TestContracts.ts"
import { TestServerReleasing } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// The same agent with a $100 largest trade: a change to lock.
const smaller = new AgentSpec({
  policies: nvdaAgent.policies.map((entry) =>
    entry.id === "tradeSize"
      ? { ...entry, config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(1_000_000n) } }
      : entry
  ) as never
})

// Each test releases the version it starts on: they share the file's deployment, so they run one after another.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServerReleasing("cluster_e2e_agent_upgrades"))), {
  excludeTestServices: true, // Owner operations and trades land on the devnet on the real clock.
  timeout: "90 seconds"
})("moving an agent to new contracts", (it) => {
  describe("an agent locked on v0, after v1 is released", () => {
    it.effect("GET /api/agents/:id and /usage: the upgrade reported, today's spending still read from v0's guard", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Mover" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status !== "locking" && agent.status !== "draft",
            schedule: Schedule.spaced("250 millis")
          })
        )
        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: lock.agent.id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        const filled = yield* user.client.intents.intent({ params: { id: (created as { readonly id: IntentId }).id } })
          .pipe(
            Effect.repeat({
              until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
              schedule: Schedule.spaced("250 millis")
            })
          )
        yield* contracts.release("v1")

        const agent = yield* user.client.agents.agent({ params: { id: lock.agent.id } })
        const usage = yield* user.client.agents.usage({ params: { id: lock.agent.id } })

        assert.deepStrictEqual(
          [filled.status, agent.upgrade, usage.policies.find((policy) => policy.policy === "trade")?.used],
          ["filled", { from: "v0", to: "v1" }, 20_000_000n]
        )
      }))

    it.effect("POST /api/agents/:id/sessions: a change after it spent today moves it to v1, carrying the day", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Spender" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        const settled = user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active" && agent.pendingSpec === null,
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* settled
        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: lock.agent.id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        yield* user.client.intents.intent({ params: { id: (created as { readonly id: IntentId }).id } }).pipe(
          Effect.repeat({
            until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* contracts.release("v1")

        const change = yield* user.client.agents.change({
          params: { id: lock.agent.id },
          payload: { requestId: crypto.randomUUID() as never, spec: smaller }
        })
        yield* user.client.agents.confirm({
          params: { id: change.id },
          payload: { credential: user.passkey.assert(change.options["challenge"] as string) }
        })
        const moved = yield* settled
        const spent = yield* readSpent({
          agent: agentKey(lock.agent.id),
          account: user.account,
          contracts: contracts.sessions.v1,
          now: Math.floor(Date.now() / 1000)
        })

        assert.deepStrictEqual([moved.upgrade, spent], [null, 20_000_000n])
      }))

    it.effect("POST /api/agents/:id/sessions: a change before it trades moves it to v1, where its next buy is counted", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Upgrader" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        const settled = user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active" && agent.pendingSpec === null,
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* settled
        yield* contracts.release("v1")

        const change = yield* user.client.agents.change({
          params: { id: lock.agent.id },
          payload: { requestId: crypto.randomUUID() as never, spec: smaller }
        })
        yield* user.client.agents.confirm({
          params: { id: change.id },
          payload: { credential: user.passkey.assert(change.options["challenge"] as string) }
        })
        const moved = yield* settled
        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: lock.agent.id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        const filled = yield* user.client.intents.intent({ params: { id: (created as { readonly id: IntentId }).id } })
          .pipe(
            Effect.repeat({
              until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
              schedule: Schedule.spaced("250 millis")
            })
          )
        const now = Math.floor(Date.now() / 1000)
        const spent = yield* Effect.forEach(
          [contracts.sessions.v0, contracts.sessions.v1],
          (on) => readSpent({ agent: agentKey(lock.agent.id), account: user.account, contracts: on, now })
        )

        assert.deepStrictEqual([moved.upgrade, filled.status], [null, "filled"])
        // The buy went through v1's guard, whose ledger started empty; v0's saw nothing.
        assert.deepStrictEqual(spent, [0n, 20_000_000n])
      }))
  })
})
