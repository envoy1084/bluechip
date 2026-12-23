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
  /** Its template's promise, under its name; a custom agent has none. */
  readonly summary?: string
  /** "Buys and sells", "Only buys", "Only sells". */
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
    summary: "Buys and sells a few stocks you pick.",
    trades: "Buys and sells",
    stocks: ["NVDA", "AAPL", "MSFT", "AMD"],
    glance: "$140 of $250 today",
    budget: { used: 140, limit: 250 }
  },
  {
    id: "agt_keel",
    name: "Keel",
    state: "needs-approval",
    summary: "Keeps your target mix, trading only to bring you back to it.",
    trades: "Buys and sells",
    stocks: ["NVDA", "AAPL", "TSLA"],
    glance: "1 trade waits for your approval",
    glanceTone: "attention",
    rebalances: true
  },
  {
    id: "agt_monday",
    name: "Monday buyer",
    state: "stopped",
    summary: "Buys the stocks you pick on a schedule.",
    trades: "Only buys",
    stocks: ["MSFT"],
    glance: "Starts again at 01:00, midnight UTC"
  },
  {
    id: "agt_floor",
    name: "Floor",
    state: "paused",
    summary: "Only sells, to protect what you hold.",
    trades: "Only sells",
    stocks: ["TSLA"],
    glance: "Won't trade until you resume it"
  },
  {
    id: "agt_ridge",
    name: "Ridge",
    state: "expired",
    trades: "Buys and sells",
    stocks: ["GOOGL", "AMZN", "META", "NFLX", "ORCL"],
    glance: "Ran out on 10 Aug"
  },
  {
    id: "agt_draft",
    name: "Harbor",
    state: "unlocked",
    summary: "Buys and sells a few stocks you pick.",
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
  /** Its pill when it has no cap; a capped limit's pill says how it stands. */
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
    pill: null,
    footer: (used) => used >= 12 ? "None left. Starts again at 01:00." : `${12 - used} left until 01:00.`
  },
  {
    title: "Lost to prices this week",
    illustration: "receipt",
    used: 3.18,
    limit: null,
    of: "lost",
    pill: { label: "This week", tone: "neutral" },
    footer: "What it lost to prices over the last 7 days; it stops at $35.00.",
    format: dollars
  },
  {
    title: "Gas today",
    illustration: "bolt",
    used: 0.0021,
    limit: 0.01,
    of: "used of 0.01 ETH",
    pill: null,
    footer: "0.0079 ETH left until 01:00.",
    format: (value) => `${value} ETH`
  }
]
