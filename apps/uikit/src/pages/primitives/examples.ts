// Example data for the primitives pages, shaped like the web app's: the stocks bluechip trades at a plausible price,
// agents named as people name theirs, and trades worded as Activity words them.
import type { IconName } from "@bluechip/ui/icons/icon"

export interface ExampleStock {
  readonly symbol: string
  readonly name: string
  readonly price: number
  /** Today's change, in percent. */
  readonly change: number
}

export const STOCKS: ReadonlyArray<ExampleStock> = [
  { symbol: "NVDA", name: "Nvidia", price: 181.42, change: 1.86 },
  { symbol: "AAPL", name: "Apple", price: 241.18, change: -0.6 },
  { symbol: "MSFT", name: "Microsoft", price: 455.6, change: 0.9 },
  { symbol: "META", name: "Meta", price: 612.3, change: 1.19 },
  { symbol: "TSLA", name: "Tesla", price: 352.75, change: -2.14 },
  { symbol: "GOOGL", name: "Alphabet", price: 178.9, change: 0 },
  { symbol: "AMZN", name: "Amazon", price: 214.36, change: -0.77 },
  { symbol: "MSTR", name: "Strategy", price: 318.2, change: 2.83 },
  { symbol: "SNDK", name: "Sandisk", price: 64.85, change: 2.74 },
  { symbol: "SPCX", name: "SpaceX", price: 98.4, change: 1.29 },
  { symbol: "ANT", name: "Anthropic", price: 79.46, change: -0.42 },
  { symbol: "CRCL", name: "Circle", price: 47.12, change: 1.08 },
  { symbol: "INTC", name: "Intel", price: 53.62, change: -1.2 }
]

/** The stock for a symbol of `STOCKS`. */
export const stockOf = (symbol: string): ExampleStock => STOCKS.find((stock) => stock.symbol === symbol) ?? STOCKS[0]!

export interface ExampleAgent {
  readonly id: string
  readonly name: string
  readonly icon: IconName
  readonly says: string
}

export const AGENTS: ReadonlyArray<ExampleAgent> = [
  { id: "keep-the-mix", name: "Keep the mix", icon: "scales", says: "Rebalances to your mix once a week." },
  { id: "tech-picker", name: "Tech picker", icon: "target", says: "Buys from Nvidia, Apple and Microsoft." },
  { id: "weekly-buyer", name: "Weekly buyer", icon: "calendar", says: "Buys $50 of Apple every Friday." },
  { id: "tesla-guard", name: "Tesla guard", icon: "shield", says: "Sells Tesla if it falls under $300." }
]

/** An agent's limits as its page lists them. */
export const LIMITS: ReadonlyArray<readonly [label: string, value: string]> = [
  ["Stocks and direction", "Buys Nvidia, Apple and Microsoft"],
  ["Most at once", "Up to $100, $250 a day"],
  ["Trades a day", "12"],
  ["Max in one stock", "25%"],
  ["Cash reserve", "$200"],
  ["Fair price", "Within 1% of Chainlink"],
  ["Gas a day", "$2"],
  ["Locked until", "24 Feb"]
]

export type ExampleStatus = "Filled" | "Blocked" | "Needs your approval" | "Didn't go through"

export interface ExampleTrade {
  readonly id: string
  readonly symbol: string
  readonly agent: ExampleAgent
  readonly side: "buy" | "sell"
  readonly dollars: number
  readonly status: ExampleStatus
  /** The day in November. */
  readonly day: number
}

const SIDES = ["buy", "sell", "buy", "buy", "sell", "buy"] as const
const STATUSES: ReadonlyArray<ExampleStatus> = [
  "Filled",
  "Filled",
  "Blocked",
  "Filled",
  "Needs your approval",
  "Didn't go through"
]

export const TRADES: ReadonlyArray<ExampleTrade> = Array.from({ length: 23 }, (_, index) => ({
  id: `t-${2860 - index}`,
  symbol: STOCKS[(index * 7) % STOCKS.length]!.symbol,
  agent: AGENTS[index % AGENTS.length]!,
  side: SIDES[index % SIDES.length]!,
  dollars: Math.round((40 + ((index * 53) % 260)) * 100) / 100,
  status: STATUSES[index % STATUSES.length]!,
  day: 28 - Math.floor(index * 0.9)
}))

/** A holding: the stock and how many shares you have. */
export const HOLDINGS: ReadonlyArray<readonly [symbol: string, shares: number]> = [
  ["NVDA", 12.4],
  ["AAPL", 8],
  ["MSFT", 3.2],
  ["TSLA", 2.5],
  ["GOOGL", 6]
]
