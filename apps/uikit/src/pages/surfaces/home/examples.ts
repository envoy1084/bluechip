// Example data for the Home page, in the words the web app's home models write (`features/home/model/`). Made up.
import type { IconName } from "@bluechip/ui/icons/icon"
import { HOLDINGS, TOTAL, walk } from "../money/examples.ts"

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
}

export const NEEDS: ReadonlyArray<Need> = [
  {
    key: "recovery",
    icon: "shield",
    tone: "urgent",
    title: "Your account is being recovered",
    detail: "If it isn't you, cancel it. It can take over on Wed 2 Dec at 09:14.",
    actionLabel: "Review"
  },
  {
    key: "approvals",
    icon: "face-id",
    tone: "warn",
    title: "2 trades wait for your approval",
    detail: "From Steady Growth. The first expires in 3 h.",
    actionLabel: "Review"
  },
  {
    key: "endingSoon",
    icon: "timer",
    tone: "warn",
    title: "Dip Buyer's rules end in 2 days",
    detail: "Renew them with Face ID for another 30 days of trading.",
    actionLabel: "Renew"
  },
  {
    key: "recoveryKey",
    icon: "key",
    tone: "info",
    title: "Add a recovery key",
    detail: "If you lose this device, a second passkey gets you back in.",
    actionLabel: "Add key"
  }
]

/** The idle cash note, for someone settled whose agents can't trade. */
export const IDLE_CASH: Need = {
  key: "idleCash",
  icon: "cash",
  tone: "info",
  title: "$1,497.64 is sitting in cash",
  detail: "None of your agents can trade right now. Resume one, or start a new one.",
  actionLabel: "Agents"
}

/** One of the five first steps. */
export interface Step {
  readonly id: "cash" | "agent" | "trade" | "automation" | "recovery"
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
  }),
  automation: (done) => ({
    id: "automation",
    title: "Set up an automation",
    detail: "Buy every week or sell on a drop, even while you're away.",
    done,
    action: { label: "New automation", icon: "plus" }
  }),
  recovery: (done) => ({
    id: "recovery",
    title: "Add a recovery key",
    detail: "A second passkey, on another device or a hardware key, gets you back in if you lose this one.",
    done,
    action: { label: "Add a recovery key" }
  })
}

/** Nothing done yet: the welcome. */
export const WELCOME_STEPS: ReadonlyArray<Step> = [
  step("cash", false),
  step("agent", false),
  step("trade", false),
  step("automation", false),
  step("recovery", false)
]

/** Cash in and an agent trading: two steps left. */
export const STARTING_STEPS: ReadonlyArray<Step> = [
  step("cash", true),
  step("agent", true),
  step("trade", true),
  step("automation", false),
  step("recovery", false)
]

/** One step left. */
export const LAST_STEP: ReadonlyArray<Step> = [
  step("cash", true),
  step("agent", true),
  step("trade", true),
  step("automation", true),
  step("recovery", false)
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

/** The holdings that moved most today, biggest move first. */
export const MOVERS = HOLDINGS.toSorted((a, b) => Math.abs(b.stock.change) - Math.abs(a.stock.change)).slice(0, 3)

/** The past 7 days of your money, ending now, for the money card's sparkline. */
export const WEEK = walk("home-week", 42, TOTAL * 0.97, TOTAL, TOTAL * 0.006)

/** The top of home: the day, the greeting and where the market stands. */
export const HEADLINE = {
  today: "Monday 30 November",
  greeting: "Good afternoon, Maya",
  market: "The US market is open and closes at 21:00 your time."
} as const
