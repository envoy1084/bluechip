// An agent's trade waiting for you (`features/intents/components/approvals/ApprovalRequest.tsx`, `ApprovalBody.tsx`):
// who asks and what, every trade one Face ID sends, why it needs you and when it runs out, then Approve or Decline;
// once approved it follows each trade to its end, declined it says nothing moved.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"

/** One trade one Face ID sends: the trade, and what it gets at today's price (and its step in a plan). */
export interface ApprovalTrade {
  readonly symbol: string
  readonly trade: string
  readonly line: string
}

/** An approval as the card shows it. */
export interface Approval {
  readonly agentId: string
  readonly agentName: string
  /** "buy $150 of Nvidia", or the plan's trades in a sentence. */
  readonly asks: string
  readonly trades: ReadonlyArray<ApprovalTrade>
  readonly why: string
  readonly askedAt: string
  readonly expires: string
}

/**
 * Where the approval is: waiting, Face ID on its way, cancelled or failed, no answer after Face ID (`unknown`),
 * approved and landing, or declined.
 */
export type ApprovalFlow =
  | "waiting"
  | "signing"
  | "cancelled"
  | "failed"
  | "unknown"
  | "sending"
  | "filled"
  | "declined"

/** The card for `approval` in `flow`; pressing its buttons moves it on. */
export function ApprovalRequest(
  { approval, flow: initial = "waiting" }: { readonly approval: Approval; readonly flow?: ApprovalFlow }
) {
  const [flow, setFlow] = useState<ApprovalFlow>(initial)
  const together = approval.trades.length - 1
  const title = flow === "declined" ?
    `You declined: ${approval.asks}` :
    flow === "sending" || flow === "filled" ?
    `You approved: ${approval.asks}` :
    `${approval.agentName} wants to ${approval.asks}`

  const approve = () => {
    setFlow("signing")
    setTimeout(() => setFlow("sending"), 1200)
    setTimeout(() => setFlow("filled"), 3200)
  }

  return (
    <section aria-label={title} className="grid gap-3.5 rounded-lg bg-white px-[18px] py-4 shadow-e2">
      <div className="flex items-center gap-3">
        <AgentAvatar agentId={approval.agentId} size="lg" status="waiting" />
        <b className="min-w-0 flex-1 text-[15px] font-semibold tracking-[-0.01em]">
          {title}
        </b>
      </div>
      {flow === "sending" || flow === "filled" ?
        (
          <Outcome
            tone={flow === "filled" ? "success" : "pending"}
            title={flow === "filled"
              ? `Bought ${approval.asks.replace(/^buy /, "")}`
              : `Buying ${approval.asks.replace(/^buy /, "")}`}
            description={flow === "filled" ? "It's in your portfolio." : "Confirming on Base, usually a few seconds."}
            {...(flow === "filled"
              ? {
                actions: <Button variant="secondary" className="w-full" onClick={() => setFlow("waiting")}>Done</Button>
              }
              : {})}
          />
        ) :
        flow === "unknown" ?
        (
          <div className="grid gap-3">
            <Alert variant="warning">
              <AlertDescription>
                We didn't hear back after Face ID, so we can't tell yet whether the trade went through. Check Activity
                before you try again.
              </AlertDescription>
            </Alert>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm">Open Activity</Button>
              <Button variant="ghost" size="sm" onClick={() => setFlow("waiting")}>Done</Button>
            </div>
          </div>
        ) :
        flow === "declined" ?
        (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-label-sm text-g-600">Nothing was bought. Your cash is where it was.</p>
            <Button variant="secondary" size="sm" onClick={() => setFlow("waiting")}>Done</Button>
          </div>
        ) :
        (
          <div className="grid gap-3">
            <ul className="grid divide-y divide-ink/5 rounded-md bg-g-50 px-3.5">
              {approval.trades.map((trade) => (
                <li key={trade.trade} className="flex items-center gap-3 py-2.5">
                  <TickerChip symbol={trade.symbol} size="sm" />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <b className="text-label font-semibold">{trade.trade}</b>
                    <span className="text-label-sm text-g-500 tabular-nums">{trade.line}</span>
                  </div>
                </li>
              ))}
            </ul>
            <StatusPill tone="attention" icon="clock">{approval.expires}</StatusPill>
            {flow === "failed" ?
              (
                <Alert variant="destructive">
                  <AlertDescription>
                    This trade changed while you answered (declined, expired or sent elsewhere), so nothing more was
                    done.
                  </AlertDescription>
                </Alert>
              ) :
              flow === "cancelled" ?
              <output className="block text-label-sm text-g-600">You cancelled Face ID. Nothing was sent.</output> :
              null}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" size="sm" disabled={flow === "signing"} onClick={() => setFlow("declined")}>
                {together === 0 ? "Decline" : "Decline all"}
              </Button>
              <Button
                size="sm"
                disabled={flow === "signing"}
                aria-busy={flow === "signing" || undefined}
                onClick={approve}
              >
                {flow === "signing" ? <Spinner size={14} /> : <Icon name="face-id" size={14} />}
                <TextMorph>
                  {flow === "signing" ?
                    "Waiting for Face ID…" :
                    together === 0 ?
                    "Approve with Face ID" :
                    `Approve ${together + 1} trades with Face ID`}
                </TextMorph>
              </Button>
            </div>
          </div>
        )}
    </section>
  )
}
