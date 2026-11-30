// Every stock's market price per token, in every process, read from Valkey where `MarketFeed` keeps it: the hash at
// startup and every minute, the feed's `prices` channel in between. Before the feed has written anything (the first
// start of a deployment), one Alpaca snapshot stands in. Never holds Alpaca's stream itself: only the feed does.
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { multiplierScale, readMultipliers } from "@bluechip/chain/market/Multipliers"
import { MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as PubSub from "effect/PubSub"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Schema from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import { Alpaca, type AlpacaError } from "./alpaca/Alpaca.ts"
import { MULTIPLIERS_KEY, PRICES_CHANNEL, PRICES_KEY, toTokenPrice } from "./StoredPrices.ts"

/** Every stock's price, read from one Alpaca snapshot request and converted with `multipliers`. */
const snapshotPrices = Effect.fnUntraced(
  function*(alpaca: Alpaca["Service"], multipliers: ReadonlyMap<string, bigint>) {
    const snapshots = yield* alpaca.snapshots(StockSymbol.literals)
    return new Map([...snapshots].map(([symbol, snapshot]) => {
      const multiplier = multipliers.get(symbol) ?? multiplierScale
      return [
        symbol as StockSymbol,
        new MarketPrice({
          symbol: symbol as StockSymbol,
          price: toTokenPrice(snapshot.price, multiplier),
          tradedAt: DateTime.makeUnsafe(snapshot.tradedAt),
          previousClose: snapshot.previousClose === null ? null : toTokenPrice(snapshot.previousClose, multiplier)
        })
      ]
    }))
  }
)

/** Every stock's market price per token, live. */
export class MarketPrices extends Context.Service<MarketPrices, {
  readonly prices: Effect.Effect<ReadonlyMap<StockSymbol, MarketPrice>>
  readonly multipliers: Effect.Effect<ReadonlyMap<string, bigint>>
  /** The prices that changed, as the feed announces them (at most once a second), from when it is run. */
  readonly changes: Stream.Stream<ReadonlyArray<MarketPrice>>
  /** Subscribes now (for the scope) to the prices that change: every announcement after this returns is in it. */
  readonly subscribe: Effect.Effect<Stream.Stream<ReadonlyArray<MarketPrice>>, never, Scope.Scope>
  /** Every stock's price now, read afresh: its multiplier from the chain and one Alpaca snapshot request. */
  readonly read: Effect.Effect<ReadonlyMap<StockSymbol, MarketPrice>, ChainError | AlpacaError>
}>()("@bluechip/server/MarketPrices") {
  static readonly layer = Layer.effect(
    MarketPrices,
    Effect.gen(function*() {
      const alpaca = yield* Alpaca
      const chain = yield* ChainClient
      const redis = yield* Redis.Redis
      const decodePrice = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.toCodecJson(MarketPrice)))
      const decodePrices = Schema.decodeUnknownEffect(
        Schema.fromJsonString(Schema.toCodecJson(Schema.Array(MarketPrice)))
      )

      const prices = yield* Ref.make<ReadonlyMap<StockSymbol, MarketPrice>>(new Map())
      const multipliers = yield* Ref.make<ReadonlyMap<string, bigint>>(new Map())
      const ticks = yield* PubSub.unbounded<ReadonlyArray<MarketPrice>>()

      const merge = (moved: ReadonlyArray<MarketPrice>) =>
        Ref.update(prices, (current) => {
          const next = new Map(current)
          for (const price of moved) {
            const known = next.get(price.symbol)
            if (known === undefined || !DateTime.isLessThan(price.tradedAt, known.tradedAt)) {
              next.set(price.symbol, price)
            }
          }
          return next
        })

      const loadStored = Effect.gen(function*() {
        const stored = yield* redis.send<ReadonlyArray<string>>("HGETALL", PRICES_KEY)
        const decoded: Array<MarketPrice> = []
        for (let index = 1; index < stored.length; index += 2) {
          const price = yield* decodePrice(stored[index]).pipe(Effect.option)
          if (price._tag === "Some") decoded.push(price.value)
        }
        yield* merge(decoded)
        const storedMultipliers = yield* redis.send<ReadonlyArray<string>>("HGETALL", MULTIPLIERS_KEY)
        const next = new Map<string, bigint>()
        for (let index = 0; index + 1 < storedMultipliers.length; index += 2) {
          next.set(storedMultipliers[index]!, BigInt(storedMultipliers[index + 1]!))
        }
        if (next.size > 0) yield* Ref.set(multipliers, next)
        return decoded.length
      })

      // Subscribed before the first load, so nothing announced between them is missed.
      const announced = yield* redis.subscribe(PRICES_CHANNEL)
      const stored = yield* loadStored.pipe(Effect.orDie)
      if (stored === 0) {
        yield* snapshotPrices(alpaca, yield* Ref.get(multipliers)).pipe(
          Effect.flatMap((snapshot) => merge([...snapshot.values()])),
          Effect.catch((error) => Effect.logWarning("No stored prices, and Alpaca's snapshot failed", error))
        )
      }

      yield* Queue.take(announced).pipe(
        Effect.flatMap((message) => decodePrices(message.message)),
        Effect.tap(merge),
        Effect.flatMap((moved) => PubSub.publish(ticks, moved)),
        Effect.catchTag("SchemaError", (error) => Effect.logWarning("Skipped prices that didn't decode", error)),
        Effect.forever,
        Effect.catch((error) => Effect.logWarning("Prices' subscription dropped", error)),
        Effect.forkScoped
      )
      yield* loadStored.pipe(
        Effect.catch((error) => Effect.logWarning("Could not read stored prices", error)),
        Effect.delay("1 minute"),
        Effect.forever,
        Effect.forkScoped
      )

      return MarketPrices.of({
        prices: Ref.get(prices),
        multipliers: Ref.get(multipliers),
        changes: Stream.fromPubSub(ticks),
        subscribe: Effect.map(PubSub.subscribe(ticks), Stream.fromSubscription),
        read: readMultipliers(chain).pipe(
          Effect.flatMap((known) => snapshotPrices(alpaca, known)),
          Effect.withSpan("MarketPrices.read")
        )
      })
    })
  )
}
