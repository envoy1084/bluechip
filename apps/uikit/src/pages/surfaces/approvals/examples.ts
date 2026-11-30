// Example approvals and intent words for the kit's approvals page, as the web app words them
// (`lib/intentStatus.ts`, `features/intents/model/intentText.ts`). Every trade and time here is an example.
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"
import type { Approval } from "./ApprovalRequest.tsx"

/** Where a trade stands, in the words every screen and chat card uses. */
export const INTENT_STATUS: ReadonlyArray<
  { readonly status: string; readonly label: string; readonly tone: StatusTone }
> = [
  { status: "proposed", label: "Asked", tone: "neutral" },
  { status: "deciding", label: "Checking", tone: "pending" },
  { status: "waiting", label: "Waiting", tone: "attention" },
  { status: "needsApproval", label: "Needs your approval", tone: "pending" },
  { status: "awaitingSignature", label: "Waiting for Face ID", tone: "pending" },
  { status: "sending", label: "Sending", tone: "pending" },
  { status: "confirming", label: "Confirming", tone: "pending" },
  { status: "filled", label: "Filled", tone: "positive" },
  { status: "failed", label: "Didn't go through", tone: "negative" },
  { status: "blocked", label: "Blocked", tone: "negative" },
  { status: "declined", label: "Declined", tone: "neutral" },
  { status: "expired", label: "Timed out", tone: "neutral" },
  { status: "cancelled", label: "Cancelled", tone: "neutral" }
]

export const NIMBUS_BUY: Approval = {
  agentId: "agt_nimbus",
  agentName: "Nimbus",
  asks: "buy $150 of Nvidia",
  trades: [{ symbol: "NVDA", trade: "Buy $150 of Nvidia", line: "You get about 0.82 shares at $182.40 a share" }],
  why: "Over its $100 limit, so it needs your approval.",
  askedAt: "14:32",
  expires: "Expires in 14 min"
}

export const KEEL_PLAN: Approval = {
  agentId: "agt_keel",
  agentName: "Keel",
  asks: "sell $220 of Tesla and buy $180 of Apple and $40 of Nvidia",
  trades: [
    { symbol: "TSLA", trade: "Sell $220 of Tesla", line: "You receive about $219.40 at $341.20 a share" },
    {
      symbol: "AAPL",
      trade: "Buy $180 of Apple",
      line: "You get about 0.94 shares at $190.62 a share, step 2 of the plan"
    },
    {
      symbol: "NVDA",
      trade: "Buy $40 of Nvidia",
      line: "You get about 0.22 shares at $182.40 a share, step 2 of the plan"
    }
  ],
  why: "Over its $150 limit, so it needs your approval.",
  askedAt: "09:30",
  expires: "Expires in 3 h"
}

/** "2 trades wait for your approval", or that nothing does. */
export const waitingText = (count: number) =>
  count === 0 ?
    "Nothing waits for your approval" :
    count === 1 ?
    "1 trade waits for your approval" :
    `${count} trades wait for your approval`
