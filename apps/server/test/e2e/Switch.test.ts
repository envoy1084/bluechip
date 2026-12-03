import { Devnet } from "@bluechip/devnet/Devnet"
import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import type { IntentRequest } from "@bluechip/domain/intents/Intent"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { ActivityProjection } from "../../src/modules/activity/ActivityProjection.ts"
import { Ledger } from "../../src/modules/ledger/Ledger.ts"
import { TradeLedger } from "../../src/modules/trading/TradeLedger.ts"
import { switchAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_switch"))), {
  // The desk's workflow, the bundler and the chain run on the real clock. Each wait polls until its intent or the
  // ledger settles, bounded by the test's timeout.
  excludeTestServices: true,
  timeout: "90 seconds"
})("a switch", (it) => {
  describe("POST /api/intents, an agent's switch", () => {
    it.effect(
      "0.05 NVDA into Alphabet: filled, booked as a sale and a buy for the same dollars",
      () =>
        Effect.gen(function*() {
          const devnet = yield* Devnet
          yield* devnet.alignPools
          const user = yield* (yield* TestUsers).make
          yield* devnet.fund(user.account, "USDC", 200_000_000n)

          const lock = yield* user.client.agents.create({
            payload: {
              requestId: crypto.randomUUID() as never,
              name: "Switcher" as never,
              template: null,
              spec: switchAgent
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
          const ended = (id: IntentId) =>
            user.client.intents.intent({ params: { id } }).pipe(
              Effect.repeat({
                until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
                schedule: Schedule.spaced("250 millis")
              })
            )
          // NVIDIA's lot first, bought by the agent, for the switch's sale to close part of.
          const buy = yield* user.client.intents.create({
            payload: {
              requestId: crypto.randomUUID() as never,
              agentId: lock.agent.id,
              leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
            }
          })
          const bought = yield* ended((buy as { readonly id: IntentId }).id)
          const nvda = yield* user.client.trades.trade({ params: { id: bought.tradeId! } })

          const created = yield* user.client.intents.create({
            payload: {
              requestId: crypto.randomUUID() as never,
              agentId: lock.agent.id,
              leg: { symbol: "NVDA", side: "switch", to: "GOOGL", amount: { shares: Shares.make(5_000_000n) } }
            }
          })
          const switched = yield* ended((created as { readonly id: IntentId }).id)
          // The ledger records the fills once the settlement commits: Alphabet's lot is the last of it.
          const lots = yield* (yield* Ledger).openLots(user.id).pipe(
            Effect.repeat({
              until: (held) => held.some((lot) => lot.symbol === "GOOGL"),
              schedule: Schedule.spaced("250 millis")
            })
          )
          yield* ActivityProjection.use((projection) => projection.catchUp).pipe(
            Effect.provide(ActivityProjection.layer)
          )
          const page = yield* user.client.activity.list({ query: {} })
          const trades = page.items.flatMap((item) => item._tag === "Trade" ? [item] : [])
          const [buyOf, saleOf] = trades
          const ledger = yield* TradeLedger
          const saleRow = yield* ledger.row(saleOf!.trade.id)
          const buyRow = yield* ledger.row(buyOf!.trade.id)

          assert.strictEqual(switched.status, "filled")
          assert.deepStrictEqual(
            trades.map(({ intentId, trade }) => [trade.symbol, trade.side, trade.status, intentId]),
            [
              ["GOOGL", "buy", "filled", switched.id],
              ["NVDA", "sell", "filled", switched.id],
              ["NVDA", "buy", "filled", bought.id]
            ]
          )
          // The intent's trade is the sale; both carry the operation's transaction.
          assert.deepStrictEqual(
            [switched.tradeId, buyOf!.trade.txHash],
            [saleOf!.trade.id as TradeId, saleOf!.trade.txHash]
          )
          // Cash nets to nothing: the sale's dollars are the buy's, the shares sold at the sale's reference price.
          assert.deepStrictEqual(
            [saleOf!.trade.shares, saleOf!.trade.usdc, saleOf!.trade.price, saleOf!.trade.gapBps],
            [5_000_000n, buyOf!.trade.usdc, saleOf!.trade.reference, 0]
          )
          // The operation's gas is the sale's alone; the switch's costs beyond Chainlink are the buy's.
          assert.deepStrictEqual(
            [saleRow?.gasWei !== null, buyRow?.gasWei, saleRow?.fee, saleRow?.slippage, (buyRow?.fee ?? 0n) > 0n],
            [true, null, 0n, 0n, true]
          )
          // NVIDIA's lot is down by the shares sold; Alphabet's opened with what arrived, at the switch's dollars.
          assert.deepStrictEqual(
            lots.map((lot) => [lot.symbol, lot.remaining]),
            [["NVDA", nvda.shares - 5_000_000n], ["GOOGL", buyOf!.trade.shares]]
          )
          assert.deepStrictEqual(
            lots.filter((lot) => lot.symbol === "GOOGL").map((lot) => [lot.cost, lot.agentId]),
            [[buyOf!.trade.usdc, lock.agent.id]]
          )
        }),
      60_000
    ) // Three operations on the chain (the lock, the buy, the switch): past 15 s on CI's runners.
  })

  describe("POST /api/intents, then POST /api/intents/requests/:id/confirm, your own switch", () => {
    it.effect("0.05 NVDA into Alphabet with Face ID: filled, booked as a sale and a buy for the same dollars", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "NVDA", 10_000_000n)
        // A switch pays bluechip's fee from cash.
        yield* devnet.fund(user.account, "USDC", 1_000_000n)

        const request = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: null,
            leg: { symbol: "NVDA", side: "switch", to: "GOOGL", amount: { shares: Shares.make(5_000_000n) } }
          }
        })
        const prepared = request as IntentRequest
        yield* user.client.intents.confirm({
          params: { id: prepared.id },
          payload: { credential: user.passkey.assert(prepared.options["challenge"] as string) }
        })
        const switched = yield* user.client.intents.intent({ params: { id: prepared.intent.id } }).pipe(
          Effect.repeat({
            until: (intent) => intent.status === "filled" || intent.status === "failed",
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* ActivityProjection.use((projection) => projection.catchUp).pipe(
          Effect.provide(ActivityProjection.layer)
        )
        const page = yield* user.client.activity.list({ query: {} })
        const [buy, sale] = page.items.flatMap((item) => item._tag === "Trade" ? [item.trade] : [])

        assert.deepStrictEqual(
          page.items.map((item) =>
            item._tag === "Trade" && [item.trade.symbol, item.trade.side, item.trade.status, item.intentId]
          ),
          [["GOOGL", "buy", "filled", switched.id], ["NVDA", "sell", "filled", switched.id]]
        )
        // Cash nets to nothing.
        assert.strictEqual(buy!.usdc, sale!.usdc)
      }))
  })
})
