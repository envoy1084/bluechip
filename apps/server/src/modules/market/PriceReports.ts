// Signed price reports for the stocks a pull oracle prices (Pyth, Chainlink Data Streams): an agent's operation posts
// each to its source (`IPriceSource.update`) before it trades, so `TradeGuard` judges it at a fresh price. No
// deployment lists such a source yet, so no adapter exists: the executor reads this port with `Effect.serviceOption`,
// and without one an operation posts no report.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import type { Address, Hex } from "viem"

/** A stock a price source prices: what a report is asked for. */
export interface SourcedStock {
  readonly symbol: string
  readonly token: Address
  readonly source: Address
}

/** A source's report couldn't be had: the trade waits, as when prices can't be read. */
export class PriceReportUnavailable extends Schema.TaggedError<PriceReportUnavailable>()("PriceReportUnavailable", {
  symbol: Schema.String,
  cause: Schema.Defect()
}) {}

/** The newest signed price reports. */
export class PriceReports extends Context.Service<PriceReports, {
  /** A report by symbol for each of `stocks` whose source needs one now; a stock whose source needs none is left out. */
  readonly reportsFor: (
    stocks: ReadonlyArray<SourcedStock>
  ) => Effect.Effect<ReadonlyMap<string, Hex>, PriceReportUnavailable>
}>()("@bluechip/server/PriceReports") {
  /** Answers `reports` (by symbol) for the stocks asked about, as a pull oracle's API would. */
  static readonly layerTest = (reports: ReadonlyMap<string, Hex>) =>
    Layer.succeed(
      PriceReports,
      PriceReports.of({
        reportsFor: (stocks) =>
          Effect.succeed(
            new Map(stocks.flatMap((stock) => {
              const report = reports.get(stock.symbol)
              return report === undefined ? [] : [[stock.symbol, report] as const]
            }))
          )
      })
    )
}
