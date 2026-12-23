// Example data for the Stocks page: market times, a stock's price history and a quoted trade, in the shape the web app
// reads. Made up.
import type { PortfolioRange } from "@bluechip/ui/bluechip/portfolio-chart"
import { type ExampleStock, stockOf, walk } from "../money/examples.ts"

const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 10, 30, hours, minutes))

/** Example market times: today's close, tomorrow's pre-market open, when paused prices move again. */
export const MARKET_TIMES = {
  closesAt: at(21),
  opensAt: new Date(Date.UTC(2026, 11, 1, 9)),
  resumesAt: new Date(Date.UTC(2026, 11, 1, 1)),
  /** The last trade the free feed saw, in New York's time, once it has gone quiet after hours. */
  lastTrade: "19:58"
} as const

export const NVIDIA = stockOf("NVDA")

/** Example quote: $150 of Nvidia, a touch over its market price, as the trade box gets it back. */
export const QUOTE = { usdc: 150, price: 182.52 } as const

/** Quotes come back a touch over the market price, the same for every stock. */
export const quotedPrice = (price: number): number => price * (QUOTE.price / NVIDIA.price)

/** Example: what you hold of Nvidia, and your cash. */
export const HELD_SHARES = 21.4

/** What your Nvidia trades cost, as `costsSentence` says it under the holding. */
export const NVIDIA_COSTS_SENTENCE =
  "$4.10 in pool fees, $1.71 in bluechip fees and $0.88 of slippage, plus 0.00008 ETH of gas"
export const CASH_AVAILABLE = 1497.64

const HOUR = 3_600_000
const END = Date.UTC(2026, 10, 30, 15, 42)

const tick = (at: number, withTime: boolean) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(withTime ? { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {
      day: "numeric",
      month: "short"
    })
  }).format(at).replace(",", "")

/**
 * A stock's price over 1D, 1W, 1M and All, as the stock page's chart reads it: the past day ends at the price the page
 * heads with, and its change is the header's, so the page says one move for the day.
 */
export const priceRanges = (stock: ExampleStock): ReadonlyArray<PortfolioRange> => {
  const range = (id: string, count: number, step: number, from: number, withTime: boolean) =>
    walk(`${id}-${stock.symbol}`, count, stock.price * from, stock.price, stock.price * 0.01).map((value, index) => {
      const at = END - (count - 1 - index) * step
      return { value, label: tick(at, withTime), tick: tick(at, withTime) }
    })
  const day = range("1D", 24, HOUR, 1 / (1 + stock.change / 100), true)

  return [
    {
      id: "1D",
      description: "Past day",
      points: [...day.slice(0, -1), { value: stock.price, label: "Now", tick: "Now" }],
      change: { percent: stock.change, amount: stock.price - stock.price / (1 + stock.change / 100) }
    },
    { id: "1W", description: "Past week", points: range("1W", 42, 4 * HOUR, 0.96, false) },
    { id: "1M", description: "Past month", points: range("1M", 30, 24 * HOUR, 0.91, false) },
    { id: "All", description: "All time", points: range("All", 90, 24 * HOUR, 0.7, false) }
  ]
}
