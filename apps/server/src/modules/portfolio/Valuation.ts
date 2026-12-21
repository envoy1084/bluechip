import { type MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import { Bps, bpsBetween, Shares, Usdc, valueOf } from "@bluechip/domain/market/Units"
import { Holding, Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import * as DateTime from "effect/DateTime"
import { previousRegularClose } from "../market/Calendar.ts"
import type { Holdings } from "./AccountBalances.ts"

const zero = BigInt(0)
// Under half a cent: what a sale leaves behind when it can't take every last unit, shown nowhere ($0.00 held).
const DUST = BigInt(5_000)

/** A filled trade as the day's change reads it: the cash it took (a buy) or brought (a sale), fees included. */
export interface DayFill {
  readonly symbol: string
  readonly side: "buy" | "sell"
  readonly shares: bigint
  readonly cash: bigint
  readonly at: DateTime.Utc
}

/** From when the day's change counts fills: the earliest close the prices are compared with. */
export const dayStartOf = (prices: ReadonlyMap<StockSymbol, MarketPrice>, asOf: DateTime.Utc): DateTime.Utc =>
  [...prices.values()].reduce(
    (earliest, price) => DateTime.min(earliest, previousRegularClose(price.tradedAt)),
    previousRegularClose(asOf)
  )

/**
 * Values holdings at market prices: cash, each stock held (biggest first, with its share of the total) and the day's
 * change: what each stock is worth now, with what its sales since the previous close brought, against what was held
 * at that close (at the close) and what its buys since cost. A share bought today counts from what was paid for it,
 * not from a close it wasn't held at. A stock without a price counts as zero rather than hiding the rest; a priced
 * one worth under half a cent is dust, left out as if sold.
 */
export const valueHoldings = (
  holdings: Holdings,
  prices: ReadonlyMap<StockSymbol, MarketPrice>,
  asOf: DateTime.Utc,
  fills: ReadonlyArray<DayFill> = []
): Portfolio => {
  const cash = Usdc.make(holdings.get("USDC") ?? zero)

  // What today did to a stock: what it's worth now, with what today's sales brought, against what was held at the
  // previous close (at the close) and what today's buys cost. Nothing without a previous close.
  const dayChangeOf = (symbol: string): bigint => {
    const price = prices.get(symbol as StockSymbol)
    if (price?.previousClose == null) return zero
    const since = previousRegularClose(price.tradedAt)

    const shares = holdings.get(symbol) ?? zero
    let atClose = shares
    let cash = zero
    for (const fill of fills) {
      if (fill.symbol !== symbol || !DateTime.isGreaterThan(fill.at, since)) continue
      atClose += fill.side === "buy" ? -fill.shares : fill.shares
      cash += fill.side === "buy" ? -fill.cash : fill.cash
    }
    const now = valueOf(Shares.make(shares), price.price)
    const before = atClose > zero ? valueOf(Shares.make(atClose), price.previousClose) : zero
    return now + cash - before
  }

  const held = StockSymbol.literals.flatMap((symbol) => {
    const shares = Shares.make(holdings.get(symbol) ?? zero)
    if (shares === zero) return []

    const price = prices.get(symbol) ?? null
    const value = price === null ? Usdc.make(zero) : valueOf(shares, price.price)
    if (price !== null && value < DUST) return []

    return [{
      symbol,
      shares,
      price,
      value,
      change24h: price?.previousClose == null ? null : bpsBetween(price.price, price.previousClose),
      dayChange: dayChangeOf(symbol)
    }]
  })

  // A stock sold out today isn't held, but its sales still count.
  const heldSymbols = new Set<string>(held.map((holding) => holding.symbol))
  const soldOut = [...new Set(fills.map((fill) => fill.symbol))].filter((symbol) => !heldSymbols.has(symbol))
  const change24h = [...held.map((holding) => holding.dayChange), ...soldOut.map(dayChangeOf)]
    .reduce((sum, change) => sum + change, zero)

  const invested = Usdc.make(held.reduce((sum, holding) => sum + holding.value, zero))
  const value = Usdc.make(cash + invested)
  const weight = (part: bigint) => Bps.make(value === zero ? 0 : Number((part * BigInt(10_000)) / value))

  return new Portfolio({
    cash,
    invested,
    value,
    holdings: held
      .sort((a, b) => (a.value === b.value ? 0 : a.value > b.value ? -1 : 1))
      .map((holding) => new Holding({ ...holding, weightBps: weight(holding.value) })),
    change24h,
    asOf
  })
}
