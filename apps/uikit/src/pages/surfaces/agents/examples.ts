// Example agents for the kit's agent pages, worded as the web app words a real account's. Every name, amount and date
// here is an example.
import type { AgentState } from "@bluechip/ui/bluechip/agent-status"
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"
import type { IllustrationName } from "@bluechip/ui/illustrations/illustration"

/** One agent as its card and page read it. */
export interface ExampleAgent {
  readonly id: string
  readonly name: string
  readonly state: AgentState
  /** "Rebalancer template, created 24 Aug, locked until 22 Feb". */
  readonly summary: string
  /** "Buys and sells", "Only rebalances". */
  readonly trades: string
  readonly stocks: ReadonlyArray<string>
  /** The one thing worth knowing now, on its card. */
  readonly glance: string
  readonly glanceTone?: "attention"
  /** Today's budget, when the card draws it as a meter. */
  readonly budget?: { readonly used: number; readonly limit: number }
  readonly rebalances?: boolean
}

const AGENTS: ReadonlyArray<ExampleAgent> = [
  {
    id: "agt_nimbus",
    name: "Nimbus",
    state: "active",
    summary: "Stock picker template, created 24 Aug, locked until 22 Feb",
    trades: "Buys and sells",
    stocks: ["NVDA", "AAPL", "MSFT", "AMD"],
    glance: "$140 of $250 today",
    budget: { used: 140, limit: 250 }
  },
  {
    id: "agt_keel",
    name: "Keel",
    state: "needs-approval",
    summary: "Rebalancer template, created 2 Sept, locked until 1 Mar",
    trades: "Only rebalances",
    stocks: ["NVDA", "AAPL", "TSLA"],
    glance: "1 trade waits for your approval",
    glanceTone: "attention",
    rebalances: true
  },
  {
    id: "agt_monday",
    name: "Monday buyer",
    state: "stopped",
    summary: "Weekly buyer template, created 9 Sept, locked until 8 Mar",
    trades: "Only buys",
    stocks: ["MSFT"],
    glance: "Starts again at 01:00, midnight UTC"
  },
  {
    id: "agt_floor",
    name: "Floor",
    state: "paused",
    summary: "Stop-loss guard template, created 30 Aug, locked until 26 Feb",
    trades: "Only sells",
    stocks: ["TSLA"],
    glance: "Won't trade until you resume it"
  },
  {
    id: "agt_ridge",
    name: "Ridge",
    state: "expired",
    summary: "Custom, created 12 May, ran out on 10 Aug",
    trades: "Buys and sells",
    stocks: ["GOOGL", "AMZN", "META", "NFLX", "ORCL"],
    glance: "Ran out on 10 Aug"
  },
  {
    id: "agt_draft",
    name: "Harbor",
    state: "unlocked",
    summary: "Stock picker template, created 28 Nov",
    trades: "Buys and sells",
    stocks: ["AAPL", "COIN"],
    glance: "Lock its rules with Face ID to start it"
  }
]

export const [NIMBUS, KEEL, MONDAY, FLOOR, RIDGE, HARBOR] = AGENTS as [
  ExampleAgent,
  ExampleAgent,
  ExampleAgent,
  ExampleAgent,
  ExampleAgent,
  ExampleAgent
]

/** A limit's card on the Usage tab (the daily budget is the hero's). */
export interface ExampleLimit {
  readonly title: string
  readonly illustration: IllustrationName
  readonly used: number
  /** Its cap, for the bar; none for a limit counted over a week. */
  readonly limit: number | null
  /** What it reads after the number: "used of 12", "lost". */
  readonly of: string
  readonly pill: { readonly label: string; readonly tone: StatusTone } | null
  readonly footer: string | ((used: number) => string)
  readonly format?: (value: number) => string
}

const dollars = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`

export const LIMITS: ReadonlyArray<ExampleLimit> = [
  {
    title: "Trades today",
    illustration: "tally",
    used: 4,
    limit: 12,
    of: "used of 12",
    pill: { label: "Plenty left", tone: "positive" },
    footer: (used) => used >= 12 ? "None left. Starts again at 01:00." : `${12 - used} left until 01:00.`
  },
  {
    title: "Weekly slippage",
    illustration: "receipt",
    used: 3.18,
    limit: null,
    of: "lost",
    pill: { label: "This week", tone: "neutral" },
    footer: "Lost to prices over 7 days. It stops at 0.5% of your money.",
    format: dollars
  },
  {
    title: "Gas today",
    illustration: "bolt",
    used: 0.0021,
    limit: 0.01,
    of: "used of 0.01 ETH",
    pill: { label: "Plenty left", tone: "positive" },
    footer: "0.0079 ETH left until 01:00.",
    format: (value) => `${value} ETH`
  }
]
