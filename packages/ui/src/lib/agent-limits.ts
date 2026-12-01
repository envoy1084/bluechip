/* An agent's limits as the kit's cards read them back: what it trades, the most it spends at once and a day, its
   weekly loss limit and its mix limits, as sentences, and the three presets a new agent starts from. The web app words
   a real agent's rules from the domain's catalog; these are the same words for the kit's examples. */
import { findTicker } from "./tickers.ts"

/** Which way an agent trades. */
export type AgentTradeMode = "buy" | "sell" | "buy-and-sell"

export interface AgentLimits {
  /** Market symbols the agent may trade. */
  readonly stocks: ReadonlyArray<string>
  readonly mode: AgentTradeMode
  /** Dollars it may spend in a day. 0 means it never buys (a sell-only agent). */
  readonly dailySpend: number
  /** Dollars it trades at once on its own; anything bigger asks you. */
  readonly maxPerTrade: number
  /** Dollars it may lose to prices in a week; 0 when it has no loss limit (it only buys). */
  readonly weeklyLoss: number
  /** Percent of your money any one stock may reach; 100 for no cap. */
  readonly maxInOneStock: number
  /** Percent of your money always kept as cash (USDC). */
  readonly cashReserve: number
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

/** Whole dollars, as limits are set: "$1,000". */
export const formatDollars = (value: number): string => dollars.format(value)

export type LimitPresetName = "conservative" | "balanced" | "active"

export interface LimitPreset {
  readonly name: LimitPresetName
  readonly label: string
  readonly blurb: string
  readonly limits: Pick<AgentLimits, "dailySpend" | "maxPerTrade" | "maxInOneStock">
}

/** Three starting points, as the domain's presets set them. */
export const LIMIT_PRESETS: ReadonlyArray<LimitPreset> = [
  {
    name: "conservative",
    label: "Careful",
    blurb: "Small, careful trades",
    limits: { dailySpend: 200, maxPerTrade: 50, maxInOneStock: 20 }
  },
  {
    name: "balanced",
    label: "Balanced",
    blurb: "Most people start here",
    limits: { dailySpend: 500, maxPerTrade: 100, maxInOneStock: 30 }
  },
  {
    name: "active",
    label: "Active",
    blurb: "More room, still capped",
    limits: { dailySpend: 1000, maxPerTrade: 250, maxInOneStock: 40 }
  }
]

const stockName = (symbol: string): string => findTicker(symbol)?.name ?? symbol

const listStocks = (symbols: ReadonlyArray<string>): string => {
  const names = symbols.map(stockName)
  if (names.length === 0) return "no stocks yet"
  if (names.length > 3) return `${names.slice(0, 3).join(", ")} +${names.length - 3}`
  if (names.length === 1) return names[0]!
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
}

export interface LimitRules {
  readonly can: ReadonlyArray<string>
  readonly never: ReadonlyArray<string>
}

/** Limits read back as sentences: what the agent can do, and what it can never do. */
export const limitRules = (limits: AgentLimits): LimitRules => {
  const stocks = listStocks(limits.stocks)
  const trade = { buy: `Buy ${stocks}`, sell: `Sell ${stocks}`, "buy-and-sell": `Buy and sell ${stocks}` }[limits.mode]
  const can = [
    trade,
    ...(limits.dailySpend > 0 ? [`Spend up to ${formatDollars(limits.dailySpend)} a day`] : []),
    `Up to ${formatDollars(limits.maxPerTrade)} at once. Anything bigger asks you`
  ]
  const never = [
    "Send money out of your account",
    ...(limits.weeklyLoss > 0 ? [`Lose more than ${formatDollars(limits.weeklyLoss)} a week to prices`] : []),
    ...(limits.maxInOneStock < 100 ? [`Put over ${limits.maxInOneStock}% of your money in one stock`] : []),
    ...(limits.cashReserve > 0 ? [`Leave less than ${limits.cashReserve}% in cash`] : []),
    "Change its own limits"
  ]
  return { can, never }
}
