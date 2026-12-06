// Which price a stock shows. In the regular session, its last trade. Outside it (nights, weekends, holidays), the
// official close of the last regular session that has ended: IEX, the free feed, sees only its own after-hours trades
// (a few, often off), while the daily bar it carries closes at the closing auction's price.
import * as DateTime from "effect/DateTime"
import { marketStatus, regularCloseOn } from "./Calendar.ts"

/** A stock's latest trade and daily bars as Alpaca's snapshot gives them, in dollars per share. */
export interface SnapshotFacts {
  readonly latestTrade: { readonly price: number; readonly at: string } | null
  /** The latest daily bar: today's while it trades, else the last session's. */
  readonly dailyBar: { readonly close: number; readonly at: string } | null
  readonly prevDailyBar: { readonly close: number; readonly at: string } | null
}

/** The price shown, when it was set, and the close it's compared with (for the day's change). */
export interface LastPrice {
  readonly price: number
  readonly tradedAt: string
  readonly previousClose: number | null
}

const closedBy = (bar: { readonly at: string }, now: DateTime.Utc) =>
  !DateTime.isGreaterThan(regularCloseOn(DateTime.makeUnsafe(bar.at)), now)

/** The price to show at `now`, or `null` when the snapshot has nothing. */
export const lastPrice = (facts: SnapshotFacts, now: DateTime.Utc): LastPrice | null => {
  const trade = facts.latestTrade === null ?
    null :
    { price: facts.latestTrade.price, tradedAt: facts.latestTrade.at, previousClose: facts.prevDailyBar?.close ?? null }
  if (marketStatus(now).session === "regular") return trade

  // The last session that has closed: the latest bar once its session ended, else the one before (a bar already open
  // before the bell), whose own previous close the snapshot doesn't carry.
  if (facts.dailyBar !== null && closedBy(facts.dailyBar, now)) {
    return {
      price: facts.dailyBar.close,
      tradedAt: DateTime.formatIso(regularCloseOn(DateTime.makeUnsafe(facts.dailyBar.at))),
      previousClose: facts.prevDailyBar?.close ?? null
    }
  }
  if (facts.prevDailyBar !== null && closedBy(facts.prevDailyBar, now)) {
    return {
      price: facts.prevDailyBar.close,
      tradedAt: DateTime.formatIso(regularCloseOn(DateTime.makeUnsafe(facts.prevDailyBar.at))),
      previousClose: null
    }
  }
  return trade
}
