// The web app's words, copied from where it keeps them (`apps/web/src/lib/intentStatus.ts`, `automationWords.ts`,
// `activityText.ts`, `tradeOutcome.ts`, `tradeProblem.ts`, the screens). The kit can't import the web app, so these
// are the same strings, to be kept in step when they change there.
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"

export interface StatusWords {
  readonly label: string
  readonly tone: StatusTone
}

/** Where a trade stands (`INTENT_STATUS`). */
export const INTENT_STATUS: ReadonlyArray<StatusWords> = [
  { label: "Asked", tone: "neutral" },
  { label: "Checking", tone: "pending" },
  { label: "Waiting", tone: "attention" },
  { label: "Needs your approval", tone: "pending" },
  { label: "Waiting for Face ID", tone: "pending" },
  { label: "Sending", tone: "pending" },
  { label: "Confirming", tone: "pending" },
  { label: "Filled", tone: "positive" },
  { label: "Didn't go through", tone: "negative" },
  { label: "Blocked", tone: "negative" },
  { label: "Declined", tone: "neutral" },
  { label: "Timed out", tone: "neutral" },
  { label: "Cancelled", tone: "neutral" }
]

/** Where an automation stands (`STANDING`) and what a run came to (`RUN_RESULT`). */
export const AUTOMATION_WORDS: ReadonlyArray<StatusWords> = [
  { label: "Active", tone: "positive" },
  { label: "Needs attention", tone: "attention" },
  { label: "Paused", tone: "neutral" },
  { label: "Expired", tone: "neutral" },
  { label: "Ended", tone: "neutral" },
  { label: "Traded", tone: "positive" },
  { label: "Partly traded", tone: "attention" },
  { label: "Nothing traded", tone: "neutral" },
  { label: "Asked you", tone: "pending" },
  { label: "Told you", tone: "info" },
  { label: "Skipped", tone: "neutral" },
  { label: "Failed", tone: "negative" }
]

/** Where a deposit or withdrawal stands (`transferStatus`). */
export const TRANSFER_STATUS: ReadonlyArray<StatusWords> = [
  { label: "On its way", tone: "pending" },
  { label: "Arrived", tone: "positive" },
  { label: "Sent", tone: "positive" },
  { label: "Didn't go through", tone: "negative" }
]

export interface WordChoice {
  readonly say: string
  readonly notTo: string
  readonly why: string
}

export const WORDS: ReadonlyArray<WordChoice> = [
  {
    say: "agent",
    notTo: "bot, session key, signer",
    why: "It's a helper with a name and a butterfly, not a key."
  },
  {
    say: "limits, rules",
    notTo: "policy, permissions, session",
    why: "What it may do, as you'd say it: “Up to $100 a trade”."
  },
  {
    say: "Face ID",
    notTo: "sign, signature, wallet prompt",
    why: "What people do. A passkey is named only where you manage one."
  },
  {
    say: "cash (USDC)",
    notTo: "stablecoin, balance, funds",
    why: "It's the money you trade with; USDC says what it is."
  },
  {
    say: "buy, sell, trade",
    notTo: "UserOp, transaction, swap, order",
    why: "What happened to your money, not how it travelled."
  },
  {
    say: "your account on Base",
    notTo: "smart account, wallet, Kernel",
    why: "Only the legal pages name the contracts."
  },
  {
    say: "Didn't go through",
    notTo: "Failed, reverted, error",
    why: "Then what didn't happen: “Nothing was bought. Your cash is where it was.”"
  },
  {
    say: "Blocked by Fair price",
    notTo: "Policy violation, rejected",
    why: "The limit by its title and why, so people see it working."
  },
  {
    say: "lock, locked until 24 Feb",
    notTo: "deploy, install, enable session",
    why: "Rules are locked with Face ID for a time, then they run out."
  },
  {
    say: "a little ETH for gas",
    notTo: "paymaster, sponsorship, bundler",
    why: "Gas is said plainly, and only when it's why something waits."
  }
]

export interface SideBySide {
  readonly where: string
  readonly good: string
  readonly bad: string
}

/** Real strings from the web app, beside how they'd read if written the wrong way. */
export const SIDE_BY_SIDE: ReadonlyArray<SideBySide> = [
  {
    where: "A buy that didn't go through",
    good: "Your buy didn't go through. Base didn't take it. Nothing was bought. Your cash is where it was.",
    bad: "Transaction failed: UserOperation reverted (AA23)."
  },
  {
    where: "An agent's trade over its limit",
    good: "Over its $100 limit, so it needs your approval.",
    bad: "Session key policy exceeded · approval required"
  },
  {
    where: "A trade a limit stopped",
    good: "Blocked by Fair price: the pool's price is 1.40% off Chainlink's, more than the 1% allowed.",
    bad: "Error: oracle deviation check failed."
  },
  {
    where: "Waiting for prices",
    good: "Waiting: prices are paused and this agent doesn't trade on them. It tries again at 14:30.",
    bad: "Pending · market data stale"
  },
  {
    where: "Not enough cash",
    good: "You have $1,240.50 in cash. Lower the amount.",
    bad: "Insufficient USDC balance."
  },
  {
    where: "A draft agent",
    good: "It can't trade until you lock its rules with Face ID. Nothing has been sent to Base.",
    bad: "Session not installed. Sign to enable permissions."
  },
  {
    where: "The landing",
    good: "Agents act only on the instructions and limits you set. Prices go down as well as up.",
    bad: "Let AI grow your portfolio and beat the market."
  },
  {
    where: "A view that didn't load",
    good:
      "We couldn't load your activity. Check your connection and try again. Your money is safe, only this view didn't load.",
    bad: "Something went wrong."
  }
]
