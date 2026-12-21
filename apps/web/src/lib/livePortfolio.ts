// The portfolio between the server's valuations: its holdings moved by each live price.
import type { MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import { Bps, bpsBetween, Usdc, valueOf } from "@bluechip/domain/market/Units"
import { Holding, Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import * as DateTime from "effect/DateTime"

/** Holdings revalued at newer market prices, so the portfolio moves with every `PriceTick`. */
export const revalue = (portfolio: Portfolio, live: ReadonlyMap<StockSymbol, MarketPrice>): Portfolio => {
  if (portfolio.holdings.every((holding) => !live.has(holding.symbol))) return portfolio

  const holdings = portfolio.holdings.map((holding) => {
    const price = live.get(holding.symbol) ?? holding.price
    if (price === null || price === holding.price) return holding
    // A tick older than the price the server valued at (kept from before a refetch) is behind it.
    if (holding.price !== null && DateTime.isLessThan(price.tradedAt, holding.price.tradedAt)) return holding

    const value = valueOf(holding.shares, price.price)
    // A new session since the server valued it: every share was held at its previous close (a fill since refetches).
    const newSession = price.previousClose !== null && price.previousClose !== holding.price?.previousClose
    return new Holding({
      ...holding,
      price,
      value,
      change24h: price.previousClose === null ? holding.change24h : bpsBetween(price.price, price.previousClose),
      // The server's change knows today's fills: only what the newer price did to the holding is added to it.
      dayChange: newSession ?
        value - valueOf(holding.shares, price.previousClose!) :
        holding.dayChange + value - holding.value
    })
  })

  const invested = Usdc.make(holdings.reduce((sum, holding) => sum + holding.value, BigInt(0)))
  const value = Usdc.make(portfolio.cash + invested)
  const change24h = holdings.reduce(
    (sum, holding, index) => sum + holding.dayChange - portfolio.holdings[index]!.dayChange,
    portfolio.change24h
  )

  return new Portfolio({
    ...portfolio,
    invested,
    value,
    change24h,
    holdings: holdings.map((holding) =>
      new Holding({
        ...holding,
        weightBps: Bps.make(value === BigInt(0) ? 0 : Number((holding.value * BigInt(10_000)) / value))
      })
    )
  })
}
