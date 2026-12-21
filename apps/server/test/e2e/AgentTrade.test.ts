import { Devnet } from "@bluechip/devnet/Devnet"
import { AgentGas, AgentUsage } from "@bluechip/domain/agents/Agent"
import type { IntentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_agent_trade"))), {
  // The desk's workflow, the bundler and the chain run on the real clock. Each wait polls until its agent or trade
  // settles, with no count of its own: the test's timeout bounds it, so a busy runner has the whole budget.
  excludeTestServices: true,
  timeout: "60 seconds"
})("an agent's trade", (it) => {
  describe("POST /api/agents, its lock, then POST /api/intents", () => {
    it.effect("locked with Face ID, a $20 buy of NVDA: planned, sent on its lane, filled", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)

        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Buyer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        // The lock lands in the background: the agent trades once it's active.
        const agent = yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
            schedule: Schedule.spaced("250 millis")
          })
        )
        assert.strictEqual(agent.status, "active")
        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: agent.id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        const id = (created as { readonly id: IntentId }).id
        const ended = yield* user.client.intents.intent({ params: { id } }).pipe(
          Effect.repeat({
            until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
            schedule: Schedule.spaced("250 millis")
          })
        )

        assert.deepStrictEqual(
          [agent.status, ended.status, ended.lane, ended.route?.legs.map((leg) => leg.venue)],
          ["active", "filled", 0, ["single"]]
        )
      }))

    it.effect("GET /api/intents/:id/route: the filled trade's plan, bluechip's fee from its $20, and the gas it paid", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        // Gas from your cash: Circle's paymaster takes it in USDC, on the devnet as on Base (nothing sponsors there).
        yield* user.client.gas.change({ payload: { requestId: crypto.randomUUID() as never, mode: "usdcOnly" } })

        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Buyer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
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
        const id = (created as { readonly id: IntentId }).id
        yield* user.client.intents.intent({ params: { id } }).pipe(
          Effect.repeat({
            until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
            schedule: Schedule.spaced("250 millis")
          })
        )

        const sent = yield* user.client.intents.route({ params: { id } })

        // Free's 30 bps, taken from the $20: $19.940180 bought with, $0.059820 to bluechip.
        assert.deepStrictEqual(
          [
            sent.plan.route.legs.map((leg) => leg.venue),
            sent.plan.route.amountIn,
            sent.plan.fee,
            sent.gas?.payer,
            (sent.gas?.usd ?? 0) > 0
          ],
          [["single"], 19_940_180n, { bps: 30, usdc: 59_820n }, "usdc", true]
        )
      }))

    it.effect("GET /api/agents/:id/usage: the filled trade's gas in its agent's month", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        // Gas from your cash: Circle's paymaster takes it in USDC, on the devnet as on Base (nothing sponsors there).
        yield* user.client.gas.change({ payload: { requestId: crypto.randomUUID() as never, mode: "usdcOnly" } })

        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Payer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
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
        const id = (created as { readonly id: IntentId }).id
        yield* user.client.intents.intent({ params: { id } }).pipe(
          Effect.repeat({
            until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
            schedule: Schedule.spaced("250 millis")
          })
        )
        const sent = yield* user.client.intents.route({ params: { id } })

        const usage = yield* user.client.agents.usage({ params: { id: lock.agent.id } })

        // The lock was the owner's operation, sponsored: it isn't the agent's gas.
        assert.deepStrictEqual(usage.gasThisMonth, new AgentGas({ sponsoredUsd: 0, usdcUsd: sent.gas!.usd }))
      }))

    it.effect("a $20 buy with exactly $20 and gas from your cash: waits for cash, never sent to fail", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 20_000_000n)
        yield* user.client.gas.change({ payload: { requestId: crypto.randomUUID() as never, mode: "usdcOnly" } })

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
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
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
        const id = (created as { readonly id: IntentId }).id
        const intent = yield* user.client.intents.intent({ params: { id } }).pipe(
          Effect.repeat({
            until: (current) => !["proposed", "deciding", "sending"].includes(current.status),
            schedule: Schedule.spaced("250 millis")
          })
        )

        assert.deepStrictEqual(
          [intent.status, intent.decision?._tag, intent.decision?._tag === "Wait" ? intent.decision.reason : null],
          ["waiting", "Wait", "cash"]
        )
      }))

    it.effect("GET /api/agents/:id/usage: a draft agent, nothing counted and no gas", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Drafty" as never, template: null, spec: nvdaAgent }
        })

        const usage = yield* user.client.agents.usage({ params: { id: lock.agent.id } })

        assert.deepStrictEqual(
          usage,
          new AgentUsage({ policies: [], gasThisMonth: new AgentGas({ sponsoredUsd: 0, usdcUsd: 0 }) })
        )
      }))
  })
})
