// Example content for the kit's agent builder, worded as the web app's catalog words it: the starting points, the
// stocks to pick from, and each policy row as it folds. Every amount here is an example.
import { AGENT_TEMPLATES } from "@bluechip/ui/bluechip/template-picker"
import type { IllustrationName } from "@bluechip/ui/illustrations/illustration"
import type { ChangeKind } from "../agents/ChangeRows.tsx"

const illustrationOf = (name: string): IllustrationName =>
  AGENT_TEMPLATES.find((template) => template.name === name)?.illustration ?? "certificate"

/**
 * A starting point on the first step: a built-in template (in the catalog's order, tagged with which way it trades),
 * a saved one (told apart by its stocks and daily budget), or from scratch.
 */
export interface Origin {
  readonly value: string
  readonly title: string
  readonly summary: string
  readonly tag: string
  readonly illustration: IllustrationName
  readonly saved?: boolean
}

export const ORIGINS: ReadonlyArray<Origin> = [
  {
    value: "rebalancer",
    title: "Rebalancer",
    summary: "Keeps your target mix, trading only to bring you back to it.",
    tag: "Buys and sells",
    illustration: illustrationOf("rebalancer")
  },
  {
    value: "stockPicker",
    title: "Stock picker",
    summary: "Buys and sells a few stocks you pick.",
    tag: "Buys and sells",
    illustration: illustrationOf("stock-picker")
  },
  {
    value: "weeklyBuyer",
    title: "Weekly buyer",
    summary: "Buys the stocks you pick on a schedule.",
    tag: "Only buys",
    illustration: illustrationOf("weekly-buyer")
  },
  {
    value: "stopLossGuard",
    title: "Stop-loss guard",
    summary: "Only sells, to protect what you hold.",
    tag: "Only sells",
    illustration: illustrationOf("stop-loss-guard")
  },
  {
    value: "saved-chips",
    title: "Chip basket",
    summary: "NVDA, AMD and AVGO, $400 a day.",
    tag: "Saved, buys and sells",
    illustration: illustrationOf("stock-picker"),
    saved: true
  },
  {
    value: "scratch",
    title: "Start from scratch",
    summary: "Only the rules every agent has. Add the rest yourself.",
    tag: "Custom",
    illustration: "seedling"
  }
]

/** The stocks bluechip lists, for the stock picker. */
export const STOCKS: ReadonlyArray<{ readonly symbol: string; readonly name: string }> = [
  { symbol: "NVDA", name: "Nvidia" },
  { symbol: "AAPL", name: "Apple" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "AMD", name: "AMD" },
  { symbol: "TSLA", name: "Tesla" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "META", name: "Meta" },
  { symbol: "COIN", name: "Coinbase" }
]

/** Which way it trades, with what each choice means. */
export const DIRECTIONS = [
  {
    value: "both",
    label: "Buy and sell",
    help: "It may buy and sell the stocks you pick. It comes with a weekly loss limit."
  },
  { value: "buy", label: "Buy only", help: "It only ever buys. It can never sell what you hold." },
  {
    value: "sell",
    label: "Sell only",
    help: "It only ever sells, so it never spends your cash. It comes with a weekly loss limit."
  }
] as const

/** One policy as its row reads, folded: what it does now, or what it would do when off. */
export interface PolicyExample {
  readonly id: string
  readonly title: string
  /** Every agent has it, so it carries a lock instead of a switch. */
  readonly required: boolean
  readonly on: boolean
  readonly summary: string
  readonly offSummary?: string
  /** What switching it also changes, or why it can't switch, said on its switch rather than in the summary. */
  readonly note?: string
  /** What it means, beside its title, when its one field is named by the title. */
  readonly help?: string
  /** Its field, as the editor sets it. */
  readonly field?: {
    readonly label: string
    readonly unit: "dollars" | "percent" | "count"
    readonly value: number
    readonly max: number
    readonly step: number
  }
  /** How it compares with the rules in force, on the edit page. */
  readonly change?: ChangeKind
}

/** What each venue choice means, beside the "Where it trades" rule's title. */
export const VENUES_HELP =
  "Best price trades wherever the price is best, on Aerodrome or KyberSwap, and comes with a weekly loss limit. Aerodrome only trades only in Aerodrome's pools."

export const LIMIT_POLICIES: ReadonlyArray<PolicyExample> = [
  {
    id: "tradeSize",
    title: "Most at once",
    required: true,
    on: true,
    summary: "Up to $100 at once. Anything bigger asks you.",
    field: { label: "Most at once", unit: "dollars", value: 100, max: 1000, step: 10 },
    change: "tighter"
  },
  {
    id: "slippageBudget",
    title: "Weekly loss limit",
    required: true,
    on: true,
    summary: "Never lose more than $20 to prices in a week.",
    help:
      "What it may lose to prices, its fills against Chainlink's, over any seven days. It frees up as the week ages.",
    field: { label: "Weekly loss limit", unit: "dollars", value: 20, max: 100, step: 0.5 }
  },
  {
    id: "stockCap",
    title: "Max in one stock",
    required: false,
    on: true,
    summary: "Never put over 30% of your money in one stock.",
    offSummary: "The largest share of your money its trades may put in one stock.",
    field: { label: "Max in one stock", unit: "percent", value: 30, max: 100, step: 5 },
    change: "added"
  },
  {
    id: "cashReserve",
    title: "Cash reserve",
    required: false,
    on: false,
    summary: "Never leave less than 10% in cash.",
    offSummary: "The share of your money its trades always leave in cash.",
    field: { label: "Cash reserve", unit: "percent", value: 10, max: 50, step: 5 }
  },
  {
    id: "rebalance",
    title: "Target mix",
    required: false,
    on: false,
    summary: "Trade only to bring you back to your target mix, once it drifts 5%.",
    offSummary: "Your target mix: it only trades to bring the portfolio back to it, once it drifts past the trigger.",
    note: "Turning it on makes it trade only toward your mix."
  },
  {
    id: "stopLossFloor",
    title: "Stop-loss floor",
    required: false,
    on: false,
    summary: "Never sell Apple above $170.",
    offSummary: "Sells a stock only at or under the floor you set."
  },
  {
    id: "unitLimits",
    title: "Share limits",
    required: false,
    on: false,
    summary: "Never move more than 10 shares of Tesla at once, or 25 a day.",
    offSummary: "The most shares of a stock it may move at once and in a day, whatever the price."
  },
  {
    id: "gasBudget",
    title: "Gas a day",
    required: true,
    on: true,
    summary: "Spend up to 0.01 ETH on gas a day."
  }
]

export const FINE_TUNING: ReadonlyArray<PolicyExample> = [
  {
    id: "venues",
    title: "Where it trades",
    required: true,
    on: true,
    summary: "Trade through Aerodrome and KyberSwap.",
    help: VENUES_HELP
  },
  {
    id: "fairPrice",
    title: "Fair price",
    required: false,
    on: true,
    summary: "Never trade more than 1% away from Chainlink's price.",
    field: { label: "Furthest from Chainlink's price", unit: "percent", value: 1, max: 3, step: 0.25 }
  },
  {
    id: "tradesPerDay",
    title: "Trades a day",
    required: true,
    on: true,
    summary: "Trade 12 times a day at most.",
    help: "The most trades it sends in a day; 500 or more is no limit of its own. Resets at 01:00, midnight UTC.",
    field: { label: "Trades a day", unit: "count", value: 12, max: 50, step: 1 }
  }
]

/** The automations a stock picker comes with, on the review. */
export const TEMPLATE_AUTOMATIONS = [
  { name: "Buy the dip", sentence: "When Nvidia falls 10% from its high, buy $100 of Nvidia.", kept: true },
  { name: "Take profit", sentence: "When Apple is 20% above today's price, sell a quarter of your Apple.", kept: false }
] as const

/** What it can do once it's live, three lines at most, on the done step. */
export const CAN_NOW = [
  "Buy and sell Nvidia, Apple and Microsoft",
  "Spend up to $250 a day on buys",
  "Up to $100 at once. Anything bigger asks you"
] as const

/** Where an agent may trade, as its venues field offers it; what each means is said once, beside the rule's title. */
export const VENUES = [
  { value: "bestPrice", label: "Best price" },
  { value: "aerodrome", label: "Aerodrome only" }
] as const
