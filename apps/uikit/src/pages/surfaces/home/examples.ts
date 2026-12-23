// Example data for the Home page, in the words the web app's home models write (`features/home/model/`). Made up.
import type { AllocationPart } from "@bluechip/ui/bluechip/allocation-bar"
import type { IconName } from "@bluechip/ui/icons/icon"
import { CASH, HOLDINGS, TOTAL, walk } from "../money/examples.ts"

/** How pressing a need is: urgent first, then a warning, then a note. */
export type Tone = "urgent" | "warn" | "info"

/** One line of "Needs you": what it is, one sentence on it, and its one way to act. */
export interface Need {
  readonly key: string
  readonly icon: IconName
  readonly tone: Tone
  readonly title: string
  readonly detail: string
  readonly actionLabel: string
  /** Where its button goes in the app. */
  readonly opens: string
}

export const NEEDS: ReadonlyArray<Need> = [
  {
    key: "recovery",
    icon: "shield",
    tone: "urgent",
    title: "Your account is being recovered",
    detail: "If it isn't you, cancel it. It can take over on Wed 2 Dec at 09:14.",
    actionLabel: "Review",
    opens: "the recovery"
  },
  {
    key: "approvals",
    icon: "face-id",
    tone: "warn",
    title: "2 trades wait for your approval",
    detail: "From Steady Growth. The first expires in 3 h.",
    actionLabel: "Review",
    opens: "Approvals"
  },
  {
    key: "endingSoon",
    icon: "timer",
    tone: "info",
    title: "Dip Buyer's rules end in 2 days",
    detail: "Renew them with Face ID for another 30 days of trading.",
    actionLabel: "Renew",
    opens: "Dip Buyer"
  },
  {
    key: "recoveryKey",
    icon: "key",
    tone: "info",
    title: "Add a recovery key",
    detail: "If you lose this device, a second passkey gets you back in.",
    actionLabel: "Add key",
    opens: "Security"
  },
  {
    key: "claimName",
    icon: "user",
    tone: "info",
    title: "Claim your name",
    detail: "People can send to your name instead of your address.",
    actionLabel: "Pick a name",
    opens: "Your name"
  }
]

/** The needs you can dismiss for good: suggestions, never something that needs you (`DismissibleNeed`). */
export const DISMISSIBLE: ReadonlyArray<string> = ["recoveryKey", "idleCash", "claimName"]

/** The idle cash note, for someone settled whose agents can't trade. */
export const IDLE_CASH: Need = {
  key: "idleCash",
  icon: "cash",
  tone: "info",
  title: "$1,497.64 is sitting in cash",
  detail: "None of your agents can trade right now. Resume one, or start a new one.",
  actionLabel: "Agents",
  opens: "Agents"
}

/** One of the three first steps. */
export interface Step {
  readonly id: "cash" | "agent" | "trade"
  readonly title: string
  readonly detail: string
  readonly done: boolean
  /** The next step's one button. */
  readonly action: { readonly label: string; readonly icon?: IconName }
}

const step = (id: Step["id"], done: boolean): Step => STEP_COPY[id](done)

const STEP_COPY: Readonly<Record<Step["id"], (done: boolean) => Step>> = {
  cash: (done) => ({
    id: "cash",
    title: "Add cash",
    detail: "Send USDC on Base. It's yours to invest or take out at any time.",
    done,
    action: { label: "Add cash", icon: "plus" }
  }),
  agent: (done) => ({
    id: "agent",
    title: "Create your first agent",
    detail: "Pick a template and set its limits. It can only trade inside them.",
    done,
    action: { label: "New agent", icon: "plus" }
  }),
  trade: (done) => ({
    id: "trade",
    title: "Let it make a first trade",
    detail: "It trades when its rules and the market allow, or when you ask it to.",
    done,
    action: { label: "Open your agent" }
  })
}

/** Nothing done yet: the welcome. */
export const WELCOME_STEPS: ReadonlyArray<Step> = [
  step("cash", false),
  step("agent", false),
  step("trade", false)
]

/** Cash in and a draft left unlocked: the agent step points at the draft. */
export const DRAFT_STEPS: ReadonlyArray<Step> = [
  step("cash", true),
  {
    ...step("agent", false),
    detail: "Momentum is a draft. Lock its rules with Face ID to start it.",
    action: { label: "Finish it" }
  },
  step("trade", false)
]

/** Cash in and an agent locked: its first trade left. */
export const STARTING_STEPS: ReadonlyArray<Step> = [
  step("cash", true),
  step("agent", true),
  step("trade", false)
]

/** What's coming up this week: automations' next runs and agents' rules ending. */
export interface Upcoming {
  readonly key: string
  readonly kind: "run" | "rulesEnd"
  readonly when: string
  readonly title: string
  readonly detail: string
}

export const UPCOMING: ReadonlyArray<Upcoming> = [
  {
    key: "weekly",
    kind: "run",
    when: "Today, 16:30",
    title: "Weekly Nvidia buy runs",
    detail: "Through Steady Growth"
  },
  {
    key: "rebalance",
    kind: "run",
    when: "Tomorrow, 14:35",
    title: "Monthly rebalance runs",
    detail: "For you, with your Face ID"
  },
  {
    key: "rules",
    kind: "rulesEnd",
    when: "Tue 8 Dec, 09:00",
    title: "Steady Growth's rules end",
    detail: "Renew them to keep it trading"
  }
]

/** The live automations, said "Tesla stop-loss watches prices". */
export const WATCHING: ReadonlyArray<{ readonly name: string; readonly watches: string }> = [
  { name: "Tesla stop-loss", watches: "prices" },
  { name: "Earnings reader", watches: "the news" }
]

/** A holding as "Moving today" shows it: its move in dollars, and as a percent of what it was worth before today. */
export interface Mover {
  readonly symbol: string
  readonly name: string
  readonly value: number
  readonly dollars: number
  readonly percent: number
}

/** The holdings that moved most today, biggest move first, each by its own day (what you paid today included). */
export const MOVERS: ReadonlyArray<Mover> = HOLDINGS.map((holding) => ({
  symbol: holding.stock.symbol,
  name: holding.stock.name,
  value: holding.value,
  dollars: holding.dayChange,
  percent: (holding.dayChange / (holding.value - holding.dayChange)) * 100
})).toSorted((a, b) => Math.abs(b.percent) - Math.abs(a.percent)).slice(0, 3)

/** The past 7 days of your money, ending now, for the money card's sparkline. */
export const WEEK = walk("home-week", 42, TOTAL * 0.97, TOTAL, TOTAL * 0.006)

/** The top of home: the day, the greeting and where the market stands. */
export const HEADLINE = {
  today: "Monday 30 November",
  greeting: "Good afternoon, Maya",
  market: "The US market is open and closes at 21:00 your time."
} as const

/** What your money is in, as home's strip shows it: each holding, biggest first, then cash. */
export const MIX: ReadonlyArray<AllocationPart> = [
  ...HOLDINGS.toSorted((a, b) => b.value - a.value).map((holding) => ({
    id: holding.stock.symbol,
    label: holding.stock.name,
    percent: holding.weight
  })),
  { id: "cash", label: "Cash", percent: (CASH / TOTAL) * 100 }
]

// The legend's whole percents add up to 100, as home's `wholePercents` gives them: each rounded down, the points left
// over to the parts that lost most in rounding.
const floors = MIX.map((part) => Math.floor(part.percent))
const left = 100 - floors.reduce((sum, floor) => sum + floor, 0)
const topped = new Set(
  MIX.map((part, index) => ({ index, remainder: part.percent - floors[index]! }))
    .toSorted((a, b) => b.remainder - a.remainder)
    .slice(0, left)
    .map((each) => each.index)
)

/** The mix's legend, in whole percents that add up to 100. */
export const MIX_PERCENTS: ReadonlyArray<number> = floors.map((floor, index) => topped.has(index) ? floor + 1 : floor)
