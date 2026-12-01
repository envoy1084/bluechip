// bluechip's voice, from the brand kit's voice and tone guide, with the web app's own strings wherever they differ
// (the web app is the source of truth for what is said; the guide for how).
import type { IconName } from "@bluechip/ui/icons/icon"

export const PRINCIPLES: ReadonlyArray<readonly [name: string, rule: string, example: string]> = [
  ["Plain", "The words people use for money: buy, sell, cash, shares, limit.", "Lock with Face ID"],
  ["Specific", "Name the stock, the amount, the time and the reason.", "Sold $73.61 of Nvidia and bought Apple."],
  ["Calm", "No exclamation marks, no hype, no urgency we didn't earn.", "Prices are paused for the weekend."],
  ["On your side", "Say what was protected and what you can do next.", "Nothing was bought. Your cash is where it was."]
]

export type MomentLook = "info" | "success" | "warning" | "destructive" | "empty"

export interface Moment {
  readonly label: string
  readonly icon: IconName
  readonly look: MomentLook
  readonly tone: string
  readonly title: string
  readonly body: string
  readonly actions: ReadonlyArray<string>
}

export const MOMENTS: ReadonlyArray<Moment> = [
  {
    label: "Onboarding",
    icon: "face-id",
    look: "info",
    tone: "Welcoming and brief. One idea per screen.",
    title: "Let agents invest for you, inside your limits",
    body: "No passwords and no seed phrase. Your face or fingerprint is the key, and only you have it.",
    actions: ["Create account with Face ID"]
  },
  {
    label: "An agent trades",
    icon: "check-circle",
    look: "success",
    tone: "Past tense. What happened, then the number.",
    title: "Tech picker bought $50.00 of Nvidia",
    body: "0.2756 shares at $181.42. It's in your portfolio.",
    actions: ["See trade"]
  },
  {
    label: "A limit stops a trade",
    icon: "stop-sign",
    look: "destructive",
    tone: "Reassuring, then the reason with numbers, then the choice.",
    title: "Blocked by Max in one stock",
    body: "Tesla would be 41% of your portfolio, over its 30%. Nothing was bought. Your cash is where it was.",
    actions: ["Edit rules"]
  },
  {
    label: "Approval needed",
    icon: "hand",
    look: "info",
    tone: "A clear question, the facts to answer it, and why we ask.",
    title: "Tech picker needs your approval",
    body: "It wants to buy $600.00 of Nvidia. That's over its $500 limit, so it needs your approval.",
    actions: ["Approve with Face ID", "Decline"]
  },
  {
    label: "Market closed",
    icon: "moon",
    look: "warning",
    tone: "Neutral and forward-looking. Say when, in your time.",
    title: "Prices are paused for the weekend",
    body: "Stock tokens still trade, with no live price to compare against. Prices move again on Mon 7 Dec, 00:00.",
    actions: []
  },
  {
    label: "Errors",
    icon: "warning",
    look: "destructive",
    tone: "What happened, what's safe, how to fix it. No codes.",
    title: "We couldn't reach Base",
    body: "We couldn't reach Base just now. Nothing changed, so try again in a moment.",
    actions: ["Try again"]
  },
  {
    label: "Empty states",
    icon: "agents",
    look: "empty",
    tone: "What lives here, then one action.",
    title: "No agents yet",
    body: "Start one from a template. You set its limits, and it trades only once they're locked.",
    actions: ["New agent", "Ask the assistant"]
  },
  {
    label: "Money arriving",
    icon: "cash",
    look: "success",
    tone: "Quietly pleased. The amount and what it's ready for.",
    title: "Added $500.00",
    body: "From 0x12ab…9f3e on Base. It's ready to trade.",
    actions: ["See stocks"]
  }
]

export const WORDS: ReadonlyArray<readonly [engineering: string, say: string]> = [
  ["Session key, grant, policy", "Agent and its rules"],
  ["Smart account, Kernel, wallet", "Your account"],
  ["Passkey signature, sign", "Face ID"],
  ["Oracle price collar, slippage", "Fair price"],
  ["USDC, stablecoin", "Cash (USDC)"],
  ["NVDAc, stock token", "Nvidia (NVDA)"],
  ["Revoke grant, uninstall", "Remove agent"],
  ["UserOp, transaction, tx", "Trade, deposit, withdrawal"],
  ["Paymaster, sponsorship", "Gas, in dollars"],
  ["Allowlist, token whitelist", "Stocks and direction"],
  ["maxPositionBps", "Max in one stock"],
  ["dailyCap, rate limit", "Most at once, $250 a day"],
  ["Reserve balance", "Cash reserve"],
  ["Threshold approval", "Over its $100 limit, so it needs your approval"],
  ["Reverted, failed", "Didn't go through"],
  ["Deposit address, bridge, on-ramp", "Add cash"],
  ["Deploy, instantiate", "Create, lock"],
  ["Kill switch", "Pause all agents"]
]

export const PATTERNS = {
  buttons: {
    rule: "Verb and object, sentence case, two or three words.",
    yes: ["Approve with Face ID", "Remove agent", "Add cash"],
    no: ["Submit", "OK", "Confirm", "Click here"]
  },
  errors: {
    rule: "What happened, what's safe, how to fix it.",
    yes: ["Nothing was bought.", "Try again in a moment."],
    no: ["Error 0x4e487b71", "Something went wrong.", "Invalid input"]
  },
  empty: {
    rule: "What lives here, then one action.",
    yes: ["No activity yet", "Add cash"],
    no: ["Nothing to see here!", "No data"]
  },
  toasts: {
    rule: "Past tense, one line. Offer Undo when it's possible.",
    yes: ["Paused 3 agents", "Chat deleted"],
    no: ["Success!", "Your agents have been successfully paused."]
  },
  confirmations: {
    rule: "The title asks, the body says what follows, the button repeats the verb.",
    yes: ["Delete this chat?", "Keep it", "Delete chat"],
    no: ["Are you sure?", "Yes / No", "Cancel / OK"]
  },
  numbers: {
    rule: "Through the formatters: cents, a true minus, your own time.",
    yes: ["$50.00 of Microsoft", "0.2756 shares"],
    no: ["50 USDC of MSFTc", "1.83% in green, no sign"]
  }
} as const

export const LEGAL: ReadonlyArray<readonly [name: string, line: string]> = [
  [
    "Risk",
    "Prices go down as well as up, and you can lose money. Agents follow your limits; they don't guarantee gains."
  ],
  [
    "Eligibility",
    "Tokenized US stocks are not offered to US citizens or residents, so bluechip is not available to them."
  ],
  [
    "Not advice",
    "Agents act only on the instructions and limits you set. Prices go down as well as up, and you decide what your agents may do."
  ],
  ["Not affiliated", "bluechip is not affiliated with Coinbase, Base or any token named BLUECHIP."],
  ["Examples", "Prices and amounts shown are examples."]
]

export const BANNED: ReadonlyArray<string> = [
  "guaranteed",
  "risk-free",
  "earn",
  "passive income",
  "yield",
  "beat the market",
  "to the moon",
  "can't lose",
  "free money",
  "returns of",
  "APY",
  "100x"
]

export const REWRITES: ReadonlyArray<readonly [where: string, before: string, after: string]> = [
  [
    "Blocked trade",
    "Transaction reverted: PolicyViolation(maxPositionBps)",
    "Blocked by Max in one stock: Tesla would be 41% of your portfolio, over its 30%. Nothing was bought."
  ],
  ["Locking rules", "Sign session key grant to enable agent permissions", "Lock with Face ID"],
  [
    "Market closed",
    "Oracle stale. Buys disabled until feed resumes.",
    "Prices are paused for the weekend. Prices move again on Mon 7 Dec, 00:00."
  ],
  ["Deposit", "Received 500 USDC to 0x3f…a91c", "Added $500.00, from 0x12ab…9f3e on Base"],
  [
    "New agent",
    "Agent deployed successfully!!",
    "Weekly buyer is live. Locked with Face ID until 24 Feb. Pause it any time."
  ],
  [
    "Approval",
    "Pending UserOp requires owner signature (threshold exceeded)",
    "Over its $500 limit, so it needs your approval."
  ],
  ["Landing", "Earn up to 20% a year with AI trading bots", "Let agents invest for you, inside your limits"],
  ["Fee", "Gas: 0.0000041 ETH (sponsored)", "Gas: $0.03"]
]
