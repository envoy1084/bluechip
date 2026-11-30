// Example automations for the kit's automation pages, worded as the web app words a real account's (its catalog's
// titles and examples, `lib/automationWords.ts`). Every name, amount and time here is an example.
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"
import type { IconName } from "@bluechip/ui/icons/icon"
import type { IllustrationName } from "@bluechip/ui/illustrations/illustration"

export type TriggerType = "schedule" | "priceMove" | "priceCross" | "drift" | "portfolio" | "news"

export type Standing = "active" | "failing" | "paused" | "expired" | "ended"

export type RunResult =
  | "traded"
  | "partlyTraded"
  | "blocked"
  | "notTraded"
  | "working"
  | "asked"
  | "notified"
  | "skipped"
  | "failed"

/** A sentence's part: words, a stock behind its chip, or an amount in bold. */
export type SentencePart = string | { readonly stock: string; readonly name: string } | { readonly amount: string }

export const STANDING: Readonly<Record<Standing, { readonly label: string; readonly tone: StatusTone }>> = {
  active: { label: "Active", tone: "positive" },
  failing: { label: "Needs attention", tone: "attention" },
  paused: { label: "Paused", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
  ended: { label: "Ended", tone: "neutral" }
}

/** The standings an automation's page is shown in. */
export const STANDINGS: ReadonlyArray<Standing> = ["failing", "active", "paused", "expired"]

export const RUN_RESULT: Readonly<Record<RunResult, { readonly label: string; readonly tone: StatusTone }>> = {
  traded: { label: "Traded", tone: "positive" },
  partlyTraded: { label: "Partly traded", tone: "attention" },
  blocked: { label: "Blocked", tone: "negative" },
  notTraded: { label: "Nothing traded", tone: "neutral" },
  working: { label: "Trading", tone: "pending" },
  asked: { label: "Asked you", tone: "pending" },
  notified: { label: "Told you", tone: "info" },
  skipped: { label: "Skipped", tone: "neutral" },
  failed: { label: "Failed", tone: "negative" }
}

export const TRIGGER_ART: Readonly<Record<TriggerType, IllustrationName>> = {
  schedule: "calendar",
  priceMove: "price-move",
  priceCross: "price-level",
  drift: "target",
  portfolio: "pie",
  news: "newspaper"
}

/** The triggers, with their catalog title and first example, as the empty list offers them. */
export const TRIGGERS: ReadonlyArray<{ readonly type: TriggerType; readonly title: string; readonly example: string }> =
  [
    { type: "schedule", title: "On a schedule", example: "Every Monday buy $50 of Apple" },
    { type: "priceMove", title: "Price move", example: "If NVIDIA falls 10% from its high, sell half" },
    { type: "priceCross", title: "Price crosses a level", example: "When Apple goes above $250, sell $100" },
    { type: "drift", title: "Mix drifts", example: "Keep me at 60/40 and rebalance when I drift 5%" },
    { type: "portfolio", title: "Portfolio level", example: "When cash falls under 10%, sell $100 of Apple" },
    {
      type: "news",
      title: "News",
      example: "If there's material bad news on my chip stocks, ask me whether to sell"
    }
  ]

/** Who trades for it: you with Face ID, or an agent. */
export type Trader = { readonly agent: { readonly id: string; readonly name: string } } | {
  readonly you: "trades" | "tells"
}

/** One automation as its row and page read it. */
export interface ExampleAutomation {
  readonly id: string
  readonly name: string
  readonly trigger: TriggerType
  readonly triggerTitle: string
  readonly standing: Standing
  readonly sentence: ReadonlyArray<SentencePart>
  readonly trader: Trader
  readonly now: { readonly icon: IconName; readonly text: string }
  readonly lastRan: { readonly when: string; readonly result: RunResult } | null
  readonly attention: string | null
  /** Its latest runs, newest first. */
  readonly runs: ReadonlyArray<RunResult>
}

const NIMBUS = { id: "agt_nimbus", name: "Nimbus" }
const KEEL = { id: "agt_keel", name: "Keel" }

export const AUTOMATIONS: ReadonlyArray<ExampleAutomation> = [
  {
    id: "aut_dip",
    name: "Buy the dip",
    trigger: "priceMove",
    triggerTitle: "Price move",
    standing: "failing",
    sentence: ["When ", { stock: "NVDA", name: "Nvidia" }, " falls ", { amount: "10%" }, " from its high, buy ", {
      amount: "$100"
    }, " of Nvidia"],
    trader: { agent: NIMBUS },
    now: { icon: "eye", text: "Watching Nvidia, 4% under its high" },
    lastRan: { when: "2 h ago", result: "failed" },
    attention: "Its last run failed. The price feed was more than an hour old, so it didn't trade.",
    runs: ["failed", "traded", "traded", "blocked", "traded"]
  },
  {
    id: "aut_monday",
    name: "Monday buy",
    trigger: "schedule",
    triggerTitle: "On a schedule",
    standing: "active",
    sentence: ["Every Monday at 10:00, buy ", { amount: "$50" }, " of ", { stock: "MSFT", name: "Microsoft" }],
    trader: { you: "trades" },
    now: { icon: "clock", text: "Next on Mon 1 Dec at 10:00" },
    lastRan: { when: "Mon 24 Nov", result: "traded" },
    attention: null,
    runs: ["traded", "traded", "asked", "traded", "traded", "traded", "skipped", "traded"]
  },
  {
    id: "aut_chips",
    name: "Chip news check",
    trigger: "news",
    triggerTitle: "News",
    standing: "active",
    sentence: [
      "When there's a story about ",
      { stock: "NVDA", name: "Nvidia" },
      " or ",
      {
        stock: "AMD",
        name: "AMD"
      },
      " that is materially bad, ask you whether to sell ",
      { amount: "half" }
    ],
    trader: { agent: NIMBUS },
    now: { icon: "eye", text: "Watching the news on Nvidia and AMD" },
    lastRan: { when: "11:05", result: "asked" },
    attention: null,
    runs: ["asked", "skipped", "skipped", "notTraded"]
  },
  {
    id: "aut_drift",
    name: "Rebalance check",
    trigger: "drift",
    triggerTitle: "Mix drifts",
    standing: "active",
    sentence: ["When your mix drifts ", { amount: "5%" }, " from its target, trade back to the target mix"],
    trader: { agent: KEEL },
    now: { icon: "eye", text: "Watching your mix, 2.4% off" },
    lastRan: { when: "Yesterday", result: "partlyTraded" },
    attention: null,
    runs: ["partlyTraded", "traded", "traded"]
  },
  {
    id: "aut_alert",
    name: "Tesla alert",
    trigger: "priceCross",
    triggerTitle: "Price crosses a level",
    standing: "paused",
    sentence: ["When ", { stock: "TSLA", name: "Tesla" }, " falls under ", { amount: "$300" }, ", tell you"],
    trader: { you: "tells" },
    now: { icon: "pause", text: "Paused" },
    lastRan: { when: "3 Nov", result: "notified" },
    attention: null,
    runs: ["notified"]
  },
  {
    id: "aut_summer",
    name: "Summer cash top-up",
    trigger: "portfolio",
    triggerTitle: "Portfolio level",
    standing: "expired",
    sentence: ["When cash falls under ", { amount: "10%" }, ", sell ", { amount: "$100" }, " of ", {
      stock: "AAPL",
      name: "Apple"
    }],
    trader: { agent: NIMBUS },
    now: { icon: "flag", text: "Ended on 31 Aug" },
    lastRan: null,
    attention: null,
    runs: []
  }
]

export const [DIP, MONDAY, CHIPS] = AUTOMATIONS as [ExampleAutomation, ExampleAutomation, ExampleAutomation]

/** The list's filters with how many each shows. */
export const FILTERS = [
  { value: "all", label: "All", count: 6 },
  { value: "active", label: "Active", count: 4 },
  { value: "paused", label: "Paused", count: 1 },
  { value: "attention", label: "Needs attention", count: 1, warn: true }
] as const

/** The ideas to start a new automation from (`model/starters.ts`). */
export const STARTERS: ReadonlyArray<
  { readonly id: string; readonly title: string; readonly summary: string; readonly illustration: IllustrationName }
> = [
  { id: "weeklyBuy", title: "Weekly buy", summary: "Buy a set amount every week.", illustration: "calendar" },
  {
    id: "buyTheDip",
    title: "Buy the dip",
    summary: "Buy when a stock falls 10% from its high.",
    illustration: "seedling"
  },
  {
    id: "stopLoss",
    title: "Stop-loss",
    summary: "Sell it all after a 10% fall from its high.",
    illustration: "stop-sign"
  },
  {
    id: "takeProfit",
    title: "Take profit",
    summary: "Sell a quarter once it's 20% above today.",
    illustration: "rising-chip"
  },
  { id: "priceAlert", title: "Price alert", summary: "Tell you when it drops 10% under today.", illustration: "bell" },
  {
    id: "badNews",
    title: "Bad news alert",
    summary: "Tell you when a story about it is bad news.",
    illustration: "magnifier"
  }
]
