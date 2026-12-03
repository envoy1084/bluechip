import { Devnet } from "@bluechip/devnet/Devnet"
import type { Address } from "@bluechip/domain/Ids"
import { IntentRequest } from "@bluechip/domain/intents/Intent"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { Intents } from "../../src/modules/intents/Intents.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_intent_plans"))), {
  // The bundler and the chain run on the real clock. Each wait polls until its trade settles, bounded by the test's
  // timeout.
  excludeTestServices: true,
  timeout: "60 seconds"
})("a plan of your own trades", (it) => {
  describe("Intents.createPlan, then POST /api/intents/requests/:id/confirm", () => {
    it.effect("two buys and a sale: one request, one Face ID, every trade filled", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        yield* devnet.fund(user.account, "NVDA", 10_000_000n)

        const request = yield* (yield* Intents).createPlan({ id: user.id, account: user.account as Address }, {
          requestId: crypto.randomUUID(),
          agentId: null,
          legs: [
            { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } },
            { symbol: "MSFT", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } },
            { symbol: "NVDA", side: "sell", amount: { shares: Shares.make(5_000_000n) } }
          ],
          reason: "Spread across three",
          source: "assistant"
        })
        assert.isTrue(request instanceof IntentRequest)
        const prepared = request as IntentRequest

        yield* user.client.intents.confirm({
          params: { id: prepared.id },
          payload: { credential: user.passkey.assert(prepared.options["challenge"] as string) }
        })
        const ended = yield* Effect.forEach(
          [prepared.intent, ...prepared.together.map((other) => other.intent)],
          (intent) =>
            user.client.intents.intent({ params: { id: intent.id } }).pipe(
              Effect.repeat({
                until: (current) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(current.status),
                schedule: Schedule.spaced("250 millis")
              }),
              Effect.map((current) => [current.leg.symbol, current.status])
            )
        )

        assert.deepStrictEqual(ended, [["AAPL", "filled"], ["MSFT", "filled"], ["NVDA", "filled"]])
      }))

    it.effect("two buys prepared on Free: the request says the plan's one fee before Face ID", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)

        const request = yield* (yield* Intents).createPlan({ id: user.id, account: user.account as Address }, {
          requestId: crypto.randomUUID(),
          agentId: null,
          legs: [
            { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } },
            { symbol: "MSFT", side: "buy", amount: { usdc: Usdc.make(30_000_000n) } }
          ],
          reason: "Two buys",
          source: "assistant"
        })

        // 0.30% of what each buy swaps, from its amount: $0.05982 of the $20, $0.08973 of the $30.
        assert.deepStrictEqual((request as IntentRequest).fee, { bps: 30, usdc: Usdc.make(149_550n) })
      }))

    it.effect("GET /api/intents/:id/fee for a plan waiting for you: the fee its request carries", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        const request = (yield* (yield* Intents).createPlan({ id: user.id, account: user.account as Address }, {
          requestId: crypto.randomUUID(),
          agentId: null,
          legs: [
            { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } },
            { symbol: "MSFT", side: "buy", amount: { usdc: Usdc.make(30_000_000n) } }
          ],
          reason: "Two buys",
          source: "assistant"
        })) as IntentRequest

        const fee = yield* user.client.intents.approvalFee({ params: { id: request.intent.id } })

        assert.deepStrictEqual(fee, { bps: 30, usdc: Usdc.make(149_550n) })
      }))

    it.effect("two buys filled: each trade spent its own USDC, not the plan's", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)

        const request = yield* (yield* Intents).createPlan({ id: user.id, account: user.account as Address }, {
          requestId: crypto.randomUUID(),
          agentId: null,
          legs: [
            { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } },
            { symbol: "MSFT", side: "buy", amount: { usdc: Usdc.make(30_000_000n) } }
          ],
          reason: "Two buys",
          source: "assistant"
        })
        const prepared = request as IntentRequest

        yield* user.client.intents.confirm({
          params: { id: prepared.id },
          payload: { credential: user.passkey.assert(prepared.options["challenge"] as string) }
        })
        const spent = yield* Effect.forEach(
          [prepared.intent, ...prepared.together.map((other) => other.intent)],
          (intent) =>
            user.client.intents.intent({ params: { id: intent.id } }).pipe(
              Effect.repeat({
                until: (current) => current.status === "filled" || current.status === "failed",
                schedule: Schedule.spaced("250 millis")
              }),
              Effect.flatMap((current) => user.client.trades.trade({ params: { id: current.tradeId! } })),
              Effect.map((trade) => [trade.symbol, trade.status, trade.usdc])
            )
        )

        // Each less its own share of the one fee at free's 30 bps.
        assert.deepStrictEqual(spent, [["AAPL", "filled", 19_940_180n], ["MSFT", "filled", 29_910_270n]])
      }))
  })
})
