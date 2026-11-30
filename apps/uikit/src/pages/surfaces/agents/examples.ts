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
  /** Its template's promise, under the summary. */
  readonly promise: string | null
  /** "Buys and sells", "Only rebalances". */
  readonly trades: string
  readonly stocks: ReadonlyArray<string>
  /** The one thing worth knowing now, on its card. */
  readonly glance: string
  readonly glanceTone?: "attention"
  readonly rebalances?: boolean
}

export const AGENTS: ReadonlyArray<ExampleAgent> = [
  {
    id: "agt_nimbus",
    name: "Nimbus",
    state: "active",
    summary: "Stock picker template, created 24 Aug, locked until 22 Feb",
    promise: "Buys and sells a few stocks you pick.",
    trades: "Buys and sells",
    stocks: ["NVDA", "AAPL", "MSFT", "AMD"],
    glance: "$140 of $250 today"
  },
  {
    id: "agt_keel",
    name: "Keel",
    state: "needs-approval",
    summary: "Rebalancer template, created 2 Sept, locked until 1 Mar",
    promise: "Keeps your target mix, trading only to bring you back to it.",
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
    promise: "Buys the stocks you pick on a schedule.",
    trades: "Only buys",
    stocks: ["MSFT"],
    glance: "Starts again at 01:00, midnight UTC"
  },
  {
    id: "agt_floor",
    name: "Floor",
    state: "paused",
    summary: "Stop-loss guard template, created 30 Aug, locked until 26 Feb",
    promise: "Only sells, to protect what you hold.",
    trades: "Only sells",
    stocks: ["TSLA"],
    glance: "Won't trade until you resume it"
  },
  {
    id: "agt_ridge",
    name: "Ridge",
    state: "expired",
    summary: "Custom, created 12 May, ran out on 10 Aug",
    promise: null,
    trades: "Buys and sells",
    stocks: ["GOOGL", "AMZN", "META", "NFLX", "ORCL"],
    glance: "Ran out on 10 Aug"
  },
  {
    id: "agt_draft",
    name: "Harbor",
    state: "unlocked",
    summary: "Stock picker template, created 28 Nov",
    promise: "Buys and sells a few stocks you pick.",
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

/** The list's filters with how many each shows, for the six example agents. */
export const AGENT_FILTERS = [
  { value: "all", label: "All", count: 6 },
  { value: "active", label: "Active", count: 2 },
  { value: "attention", label: "Needs attention", count: 1 },
  { value: "paused", label: "Paused", count: 1 },
  { value: "notLive", label: "Not live yet", count: 1 },
  { value: "expired", label: "Ran out", count: 1 }
] as const

export const AGENT_SORTS = [
  { value: "recent", label: "Recent activity" },
  { value: "name", label: "Name" },
  { value: "spent", label: "Spent today" }
] as const

/** A limit's card on the Usage tab (the daily budget is the hero's). */
export interface ExampleLimit {
  readonly title: string
  readonly illustration: IllustrationName
  readonly used: number
  /** What it reads after the number: "used of 12", "lost". */
  readonly of: string
  readonly pill: { readonly label: string; readonly tone: StatusTone } | null
  readonly footer: string
  readonly format?: (value: number) => string
}

const dollars = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`

export const LIMITS: ReadonlyArray<ExampleLimit> = [
  {
    title: "Trades today",
    illustration: "tally",
    used: 4,
    of: "used of 12",
    pill: { label: "Plenty left", tone: "positive" },
    footer: "8 left until 01:00."
  },
  {
    title: "Weekly slippage",
    illustration: "receipt",
    used: 3.18,
    of: "lost",
    pill: { label: "This week", tone: "neutral" },
    footer: "What it lost to prices over the last 7 days; it stops at 0.5% of your money.",
    format: dollars
  },
  {
    title: "Gas today",
    illustration: "bolt",
    used: 0.0021,
    of: "used of 0.01 ETH",
    pill: { label: "Plenty left", tone: "positive" },
    footer: "0.0079 ETH left until 01:00.",
    format: (value) => `${value} ETH`
  }
]

/** Each set of rules locked for Nimbus, newest first (`SessionHistory`). */
export const SESSIONS = [
  {
    when: "Locked 3 Nov by you, until 22 Feb",
    change: "Trade size tighter, Max in one stock added.",
    status: { label: "In force", tone: "positive" },
    dot: "bg-gain shadow-[0_0_0_4px_var(--color-gain-wash)]",
    stocks: ["NVDA", "AAPL", "MSFT", "AMD"],
    limits: "$250 a day, $100 a trade, 12 trades a day",
    changed: [
      { title: "Trade size", label: "Ask you above", from: "$150", to: "$100", change: "tighter" },
      { title: "Max in one stock", label: "Max in one stock", from: null, to: "30%", change: "added" }
    ]
  },
  {
    when: "Locked 24 Aug by you, ended 3 Nov",
    change: "Its first rules.",
    status: { label: "Replaced", tone: "neutral" },
    dot: "bg-g-300",
    stocks: ["NVDA", "AAPL", "MSFT"],
    limits: "$250 a day, $150 a trade, 12 trades a day",
    changed: []
  }
] as const
