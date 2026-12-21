import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { assert, describe, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { runMarketFeed } from "../../../../src/modules/market/MarketFeed.ts"
import { MarketPrices } from "../../../../src/modules/market/MarketPrices.ts"
import { MULTIPLIERS_KEY, PRICES_KEY } from "../../../../src/modules/market/StoredPrices.ts"
import { LiveEvents } from "../../../../src/platform/live/LiveEvents.ts"
import { TestAlpaca, TestMarket } from "../../../utils/TestAlpaca.ts"
import { TestDatabase, TestValkey } from "../../../utils/TestStores.ts"

// A reader in a process of its own: its own Valkey connection, and the feed's nowhere near it.
const reader = Layer.build(Layer.fresh(MarketPrices.layer).pipe(Layer.provide(TestValkey()))).pipe(
  Effect.map((context) => Context.get(context, MarketPrices))
)

// Only this file writes the stored prices, so each test starts them empty.
const clearStoredPrices = Effect.flatMap(Redis.Redis, (redis) => redis.send("DEL", PRICES_KEY, MULTIPLIERS_KEY))

layer(
  Layer.merge(TestAlpaca, LiveEvents.layer).pipe(
    Layer.provideMerge(Layer.merge(TestValkey(), TestDatabase)),
    Layer.provideMerge(DevnetTest.layer)
  ),
  {
    excludeTestServices: true // The feed announces once a second on the real clock.
  }
)("MarketFeed", (it) => {
  describe("MarketPrices", () => {
    it.effect("with nothing stored yet, starts from Alpaca's snapshot", () =>
      Effect.gen(function*() {
        yield* clearStoredPrices

        const prices = yield* (yield* reader).prices

        assert.strictEqual(prices.get("NVDA")?.tradedAt.toJSON(), "2026-11-30T15:00:00.000Z")
      }).pipe(Effect.scoped))

    it.effect("a trade the feed takes reaches a reader in another process", () =>
      Effect.gen(function*() {
        const market = yield* TestMarket
        yield* clearStoredPrices
        yield* Effect.forkScoped(runMarketFeed)
        const prices = yield* reader
        const changes = yield* prices.subscribe

        yield* Queue.offer(market.trades, { symbol: "NVDA", price: 200, tradedAt: "2026-11-30T15:00:05Z" })
        const moved = yield* changes.pipe(
          Stream.flatMap((batch) => Stream.fromIterable(batch)),
          Stream.filter((price) => price.symbol === "NVDA" && price.tradedAt.toJSON() === "2026-11-30T15:00:05.000Z"),
          Stream.runHead
        )

        // The reader holds what the feed stored.
        const stored = yield* Effect.flatMap(Redis.Redis, (redis) => redis.send<string>("HGET", PRICES_KEY, "NVDA"))
        assert.deepStrictEqual(
          [moved._tag, JSON.parse(stored).price, (yield* prices.prices).get("NVDA")?.tradedAt.toJSON()],
          ["Some", moved._tag === "Some" ? moved.value.price.toString() : null, "2026-11-30T15:00:05.000Z"]
        )
      }).pipe(Effect.scoped))

    it.effect("the next session's first trade: compared with the price held from the last session", () =>
      Effect.gen(function*() {
        const market = yield* TestMarket
        yield* clearStoredPrices
        yield* Effect.forkScoped(runMarketFeed)
        const prices = yield* reader
        const changes = yield* prices.subscribe

        // The feed's own snapshot of the last session comes first; the next session's trade follows it.
        const [held, moved] = yield* changes.pipe(
          Stream.flatMap((batch) => Stream.fromIterable(batch)),
          Stream.filter((price) => price.symbol === "NVDA"),
          Stream.take(2),
          Stream.tap((price) =>
            price.tradedAt.toJSON() === "2026-12-01T14:31:00.000Z"
              ? Effect.void
              : Queue.offer(market.trades, { symbol: "NVDA", price: 200, tradedAt: "2026-12-01T14:31:00Z" })
          ),
          Stream.runCollect
        )

        assert.deepStrictEqual(
          [moved?.tradedAt.toJSON(), moved?.previousClose],
          ["2026-12-01T14:31:00.000Z", held?.price]
        )
      }).pipe(Effect.scoped))
  })
})
