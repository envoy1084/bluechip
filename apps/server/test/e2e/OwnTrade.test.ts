import { Devnet } from "@bluechip/devnet/Devnet"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { ActivityProjection } from "../../src/modules/activity/ActivityProjection.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_own_trade"))), {
  excludeTestServices: true, // The bundler and the chain run on the real clock.
  timeout: "60 seconds"
})("your own trade", (it) => {
  describe("POST /api/trades, then POST /api/trades/:id/confirm", () => {
    it.effect("a $25 buy of NVDA signed with Face ID: routed, sent, filled and settled once", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)

        const request = yield* user.client.trades.prepare({
          payload: {
            requestId: crypto.randomUUID() as never,
            symbol: "NVDA",
            side: "buy",
            amount: { usdc: Usdc.make(25_000_000n) }
          }
        })
        const sent = yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        })
        const trade = yield* user.client.trades.trade({ params: { id: sent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "confirming" && current.status !== "sending",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        const replayed = yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        }).pipe(Effect.flip)

        const settled = yield* (yield* EventLog).read({ userId: user.id, types: ["IntentSettled"], limit: 10 })

        // The $25 less free's 30 bps fee ($0.074775) bought the NVDA.
        assert.deepStrictEqual([trade.status, trade.usdc], ["filled", 24_925_225n])
        // Settled with its event, in the trade's transaction.
        assert.deepStrictEqual(
          settled.map(({ event }) => event._tag === "IntentSettled" && [event.tradeId, event.amountIn]),
          [[trade.id, 24_925_225n]]
        )
        // The challenge is single-use: the same signature never sends twice.
        assert.deepStrictEqual(replayed._tag === "SignatureRejected" && replayed.reason, "challenge")
      }))

    it.effect("a trade of yours on the local bundler: its gas priced as on Base, not at the chain's 1 gwei tip", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        const request = yield* user.client.trades.prepare({
          payload: {
            requestId: crypto.randomUUID() as never,
            symbol: "NVDA",
            side: "buy",
            amount: { usdc: Usdc.make(10_000_000n) }
          }
        })

        yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        })
        const settled = yield* (yield* EventLog).read({ userId: user.id, types: ["IntentSettled"], limit: 1 }).pipe(
          Effect.repeat({ until: (events) => events.length > 0, schedule: Schedule.spaced("250 millis"), times: 40 })
        )

        // Setting the account up and buying is under a million gas: at Base's fees, cents; at a 1 gwei tip, dollars.
        const gasUsd = settled.map(({ event }) => event._tag === "IntentSettled" ? event.gasUsd : -1)[0]!
        assert.isTrue(gasUsd > 0 && gasUsd < 0.1, `gas cost $${gasUsd}`)
      }))

    it.effect("two trades prepared before either is signed, signed last first: both fill", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        const filled = (id: string) =>
          user.client.trades.trade({ params: { id: id as never } }).pipe(
            Effect.repeat({
              until: (current) => current.status !== "confirming" && current.status !== "sending",
              schedule: Schedule.spaced("250 millis")
            }),
            Effect.map((trade) => trade.status)
          )
        const buy = (usdc: bigint) =>
          user.client.trades.prepare({
            payload: {
              requestId: crypto.randomUUID() as never,
              symbol: "NVDA",
              side: "buy",
              amount: { usdc: Usdc.make(usdc) }
            }
          })
        const confirm = (request: { readonly id: string; readonly options: Record<string, unknown> }) =>
          user.client.trades.confirm({
            params: { id: request.id as never },
            payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
          })
        // A first trade deploys the account: operations that deploy it can't be signed in any order.
        yield* filled((yield* confirm(yield* buy(5_000_000n))).id)

        const first = yield* buy(10_000_000n)
        const second = yield* buy(15_000_000n)
        const sentSecond = yield* confirm(second)
        const sentFirst = yield* confirm(first)

        assert.deepStrictEqual([yield* filled(sentSecond.id), yield* filled(sentFirst.id)], ["filled", "filled"])
      }))
  })

  describe("GET /api/activity", () => {
    it.effect("a filled trade of yours, with the intent it carried out", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        const request = yield* user.client.trades.prepare({
          payload: {
            requestId: crypto.randomUUID() as never,
            symbol: "NVDA",
            side: "buy",
            amount: { usdc: Usdc.make(25_000_000n) }
          }
        })
        const sent = yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        })
        yield* user.client.trades.trade({ params: { id: sent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "confirming" && current.status !== "sending",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        yield* ActivityProjection.use((projection) => projection.catchUp).pipe(
          Effect.provide(ActivityProjection.layer)
        )

        const page = yield* user.client.activity.list({ query: {} })

        assert.deepStrictEqual(
          page.items.map((item) =>
            item._tag === "Trade" && [item.trade.id, (item.intentId ?? "").startsWith("intent_")]
          ),
          [[sent.id, true]]
        )
      }))
  })
})
