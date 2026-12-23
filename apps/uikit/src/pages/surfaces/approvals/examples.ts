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
  trade: "Buy $150.00 of Nvidia",
  sent: { going: "Buying $150.00 of Nvidia", done: "Bought $150.00 of Nvidia" },
  trades: [{ symbol: "NVDA", trade: "Buy $150.00 of Nvidia", line: "You get about 0.82 shares at $182.40 a share" }],
  expires: "Expires in 14 min"
}

/** A plan of mixed sides names only its stocks, each once. */
export const KEEL_PLAN: Approval = {
  agentId: "agt_keel",
  agentName: "Keel",
  trade: "Trade Tesla, Apple and Nvidia",
  sent: { going: "Trading Tesla, Apple and Nvidia", done: "Traded Tesla, Apple and Nvidia" },
  trades: [
    { symbol: "TSLA", trade: "Sell $220.00 of Tesla", line: "You receive about $219.40 at $341.20 a share" },
    {
      symbol: "AAPL",
      trade: "Buy $180.00 of Apple",
      line: "You get about 0.94 shares at $190.62 a share, step 2 of the plan"
    },
    {
      symbol: "NVDA",
      trade: "Buy $40.00 of Nvidia",
      line: "You get about 0.22 shares at $182.40 a share, step 2 of the plan"
    }
  ],
  expires: "Expires in 3 h"
}

/** A switch is one trade moving two stocks. */
export const RIDGE_SWITCH: Approval = {
  agentId: "agt_ridge",
  agentName: "Ridge",
  trade: "Switch 0.5 shares of Apple to Microsoft",
  sent: { going: "Switching 0.5 shares of Apple to Microsoft", done: "Switched 0.5 shares of Apple to Microsoft" },
  trades: [{
    symbol: "AAPL",
    to: "MSFT",
    trade: "Switch 0.5 shares of Apple to Microsoft",
    line: "About $95.31 of Apple at $190.62 a share"
  }],
  expires: "Expires in 40 min"
}

/** "2 trades wait for your approval", or that nothing does. */
export const waitingText = (count: number) =>
  count === 0 ?
    "Nothing waits for your approval" :
    count === 1 ?
    "1 trade waits for your approval" :
    `${count} trades wait for your approval`
