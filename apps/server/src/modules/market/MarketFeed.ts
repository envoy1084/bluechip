// The one process that holds Alpaca's market data (Alpaca allows one stream per key): a cluster singleton in the
// `singletons` shard group, so one `control` runner holds it and another takes over when it stops. It keeps every
// stock's latest token price in Valkey (`prices`, and each token's multiplier from the chain, daily), from Alpaca's
// snapshots every 5 minutes and its trade stream in between, and announces what moved at most once a second: on the
// `prices` channel for every process's `MarketPrices`, and as `PriceTick` live events for browsers.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { multiplierScale, readMultipliers } from "@bluechip/chain/market/Multipliers"
import { LiveEvent } from "@bluechip/domain/Events"
import { MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import * as Singleton from "effect/cluster/Singleton"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Redis from "effect/persistence/Redis"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { count, MarketStreamReconnects } from "../../platform/telemetry/Metrics.ts"
import { Alpaca } from "./alpaca/Alpaca.ts"
import { marketStatus, previousRegularClose } from "./Calendar.ts"
import { MULTIPLIERS_KEY, PRICES_CHANNEL, PRICES_KEY, toTokenPrice } from "./StoredPrices.ts"

/** The singleton's name in the engine. */
export const MARKET_FEED = "bluechip/MarketFeed"

const PriceJson = Schema.fromJsonString(Schema.toCodecJson(MarketPrice))
const PricesJson = Schema.fromJsonString(Schema.toCodecJson(Schema.Array(MarketPrice)))

/** What the feed runs while it holds the singleton. */
export const runMarketFeed = Effect.gen(function*() {
  const alpaca = yield* Alpaca
  const chain = yield* ChainClient
  const live = yield* LiveEvents
  const redis = yield* Redis.Redis

  const multipliers = yield* Ref.make<ReadonlyMap<string, bigint>>(new Map())
  const prices = yield* Ref.make<ReadonlyMap<StockSymbol, MarketPrice>>(new Map())
  const changed = yield* Ref.make<ReadonlySet<StockSymbol>>(new Set())

  // A price older than the one held (a snapshot behind the trade stream) is dropped, except outside the regular
  // session, when the snapshot's official close replaces any after-hours trade. A dropped snapshot's previous close
  // is still Alpaca's word on it.
  const store = Effect.fnUntraced(function*(received: MarketPrice, options?: { readonly replace: boolean }) {
    const known = (yield* Ref.get(prices)).get(received.symbol)
    const older = known !== undefined && DateTime.isLessThan(received.tradedAt, known.tradedAt)
    if (older && options?.replace !== true && (received.previousClose ?? known.previousClose) === known.previousClose) {
      return
    }
    const next = older && options?.replace !== true ?
      new MarketPrice({ ...known!, previousClose: received.previousClose }) :
      received
    yield* Ref.update(prices, (current) => new Map(current).set(next.symbol, next))
    yield* Ref.update(changed, (current) => new Set(current).add(next.symbol))
    yield* redis.send("HSET", PRICES_KEY, next.symbol, yield* Schema.encodeEffect(PriceJson)(next).pipe(Effect.orDie))
  })

  const multiplierOf = (symbol: string) =>
    Effect.map(Ref.get(multipliers), (known) => known.get(symbol) ?? multiplierScale)

  const refreshMultipliers = readMultipliers(chain).pipe(
    Effect.tap((read) => Ref.set(multipliers, read)),
    Effect.flatMap((read) =>
      read.size === 0
        ? Effect.void
        : redis.send("HSET", MULTIPLIERS_KEY, ...[...read].flatMap(([symbol, value]) => [symbol, value.toString()]))
    ),
    Effect.catch((error) => Effect.logWarning("Could not read token multipliers", error))
  )

  const refreshSnapshots = Effect.gen(function*() {
    const snapshots = yield* alpaca.snapshots(StockSymbol.literals)
    const replace = marketStatus(yield* DateTime.now).session !== "regular"
    for (const [symbol, snapshot] of snapshots) {
      const multiplier = yield* multiplierOf(symbol)
      yield* store(
        new MarketPrice({
          symbol: symbol as StockSymbol,
          price: toTokenPrice(snapshot.price, multiplier),
          tradedAt: DateTime.makeUnsafe(snapshot.tradedAt),
          previousClose: snapshot.previousClose === null ? null : toTokenPrice(snapshot.previousClose, multiplier)
        }),
        { replace }
      )
    }
  }).pipe(Effect.catch((error) => Effect.logWarning("Could not read Alpaca snapshots", error)))

  const followTrades = alpaca.trades(StockSymbol.literals).pipe(
    Stream.runForEach((trade) =>
      Effect.gen(function*() {
        const tradedAt = DateTime.makeUnsafe(trade.tradedAt)
        // Outside the regular session the price shown is the official close (`lastPrice`), not IEX's few trades.
        if (marketStatus(tradedAt).session !== "regular") return
        const current = (yield* Ref.get(prices)).get(trade.symbol as StockSymbol)
        // The session's first trade: the price held is the last close itself, this session's previous close.
        const sessionStart = previousRegularClose(tradedAt)
        const previousClose = current === undefined ?
          null :
          DateTime.isLessThanOrEqualTo(current.tradedAt, sessionStart) ?
          current.price :
          current.previousClose
        yield* store(
          new MarketPrice({
            symbol: trade.symbol as StockSymbol,
            price: toTokenPrice(trade.price, yield* multiplierOf(trade.symbol)),
            tradedAt,
            previousClose
          })
        )
      })
    ),
    Effect.tapError((error) =>
      Effect.andThen(
        Effect.logWarning("Alpaca trade stream dropped", error),
        count(MarketStreamReconnects, { stream: "trades" })
      )
    ),
    Effect.retry(Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("1 minute")]))
  )

  const announce = Effect.gen(function*() {
    const symbolsChanged = yield* Ref.getAndSet(changed, new Set())
    if (symbolsChanged.size === 0) return

    const current = yield* Ref.get(prices)
    const moved = [...symbolsChanged].flatMap((symbol) => current.get(symbol) ?? [])
    yield* redis.send("PUBLISH", PRICES_CHANNEL, yield* Schema.encodeEffect(PricesJson)(moved).pipe(Effect.orDie))
    yield* live.publish(LiveEvent.cases.PriceTick.make({ prices: moved }))
  }).pipe(Effect.catch((error) => Effect.logWarning("Could not announce prices", error)))

  yield* refreshMultipliers
  yield* refreshSnapshots

  // Each refresh again after its interval: the first ones ran above.
  yield* Effect.all([
    refreshMultipliers.pipe(Effect.delay("24 hours"), Effect.forever),
    refreshSnapshots.pipe(Effect.delay("5 minutes"), Effect.forever),
    followTrades,
    announce.pipe(Effect.repeat(Schedule.spaced("1 second")))
  ], { concurrency: "unbounded", discard: true })
}).pipe(Effect.annotateLogs({ singleton: MARKET_FEED }))

/** The feed, held by one runner of the `singletons` group. */
export const MarketFeedLive = Singleton.make(MARKET_FEED, runMarketFeed, { shardGroup: "singletons" })
