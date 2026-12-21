// Alpaca at the edge, for tests of what reads market data: every stock's snapshot at the price a test sets, and a trade
// stream the test feeds. Bars and news aren't used by the market feed.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Stream from "effect/Stream"
import { Alpaca } from "../../src/modules/market/alpaca/Alpaca.ts"

/** The market a test runs: snapshots' prices (dollars a share) and trades to stream. */
export class TestMarket extends Context.Service<TestMarket, {
  readonly snapshotPrice: Ref.Ref<number>
  readonly trades: Queue.Queue<{ readonly symbol: string; readonly price: number; readonly tradedAt: string }>
}>()("test/TestMarket") {}

/** `Alpaca` answering from `TestMarket`, and `TestMarket` itself. */
export const TestAlpaca = Layer.effect(
  Alpaca,
  Effect.gen(function*() {
    const market = yield* TestMarket
    const unused = Effect.die(new Error("TestAlpaca: not used by these tests"))
    return Alpaca.of({
      snapshots: (symbols: ReadonlyArray<string>) =>
        Effect.map(Ref.get(market.snapshotPrice), (price) =>
          new Map(symbols.map((symbol: string) => [symbol, {
            price,
            tradedAt: "2026-11-30T15:00:00Z",
            // The session before closed $2 lower.
            previousClose: price - 2
          }]))),
      bars: () => unused,
      news: () => unused,
      newsStream: () => Stream.die(new Error("TestAlpaca: not used by these tests")),
      trades: () => Stream.fromQueue(market.trades)
    } as never)
  })
).pipe(Layer.provideMerge(Layer.effect(
  TestMarket,
  Effect.all({
    snapshotPrice: Ref.make(100),
    trades: Queue.unbounded<{ readonly symbol: string; readonly price: number; readonly tradedAt: string }>()
  })
)))
