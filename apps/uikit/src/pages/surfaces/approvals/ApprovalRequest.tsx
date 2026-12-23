// An agent's trade waiting for you (`features/intents/components/approvals/ApprovalRequest.tsx`, `ApprovalBody.tsx`,
// `SentTrades.tsx`): who asks and what, every trade one Face ID sends, when it runs out, then Approve or Decline; once
// approved it follows the trades to their end, declined it leaves only Done.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"

/** One trade one Face ID sends: its stock (a switch's two), the trade, and what it gets at today's price. */
export interface ApprovalTrade {
  readonly symbol: string
  /** A switch's other stock. */
  readonly to?: string
  readonly trade: string
  readonly line: string
}

/** An approval as the card shows it. */
export interface Approval {
  readonly agentId: string
  readonly agentName: string
  /** The trade, or the plan's trades, in a line: "Buy $150 of Nvidia", "Trade Tesla, Apple and Nvidia". */
  readonly trade: string
  /** How the sent trades read on their way and once they land: "Buying $150 of Nvidia", "Bought $150 of Nvidia". */
  readonly sent: { readonly going: string; readonly done: string }
  readonly trades: ReadonlyArray<ApprovalTrade>
  readonly expires: string
}

/**
 * Where the approval is: waiting, being prepared, Face ID on its way, declining, cancelled or failed, no answer after
 * Face ID (`unknown`), approved and landing, landed, or declined.
 */
export type ApprovalFlow =
  | "waiting"
  | "preparing"
  | "signing"
  | "declining"
  | "cancelled"
  | "failed"
  | "unknown"
  | "sending"
  | "filled"
  | "declined"

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** The stock a trade moves, or a switch's two, from one to the other (`LegChips`). */
function LegChips({ trade }: { readonly trade: ApprovalTrade }) {
  if (trade.to === undefined) return <TickerChip symbol={trade.symbol} size="sm" />
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <TickerChip symbol={trade.symbol} size="sm" />
      <Icon name="arrow-right" size={12} className="text-g-400" aria-hidden />
      <TickerChip symbol={trade.to} size="sm" />
    </span>
  )
}

/** The card for `approval` in `flow`; pressing its buttons moves it on. */
export function ApprovalRequest(
  { approval, flow: initial = "waiting" }: { readonly approval: Approval; readonly flow?: ApprovalFlow }
) {
  const [flow, setFlow] = useState<ApprovalFlow>(initial)
  const together = approval.trades.length - 1
  const busy = flow === "preparing" || flow === "signing" || flow === "declining"
  const trade = lowerFirst(approval.trade)
  const title = flow === "declined" ?
    `You declined: ${trade}` :
    flow === "sending" || flow === "filled" ?
    `You approved: ${trade}` :
    `${approval.agentName} wants to ${trade}`

  const approve = () => {
    setFlow("preparing")
    setTimeout(() => setFlow("signing"), 600)
    setTimeout(() => setFlow("sending"), 1800)
    setTimeout(() => setFlow("filled"), 3800)
  }
  const decline = () => {
    setFlow("declining")
    setTimeout(() => setFlow("declined"), 900)
  }

  return (
    <section aria-label={title} className="grid gap-3.5 rounded-lg bg-white px-[18px] py-4 shadow-e2">
      <div className="flex items-center gap-3">
        <AgentAvatar seed={approval.agentId} size="lg" status="waiting" />
        <b className="min-w-0 flex-1 text-[15px] font-semibold tracking-[-0.01em]">{title}</b>
      </div>
      {flow === "sending" || flow === "filled" ?
        (
          <Outcome
            tone={flow === "filled" ? "success" : "pending"}
            title={flow === "filled" ? approval.sent.done : approval.sent.going}
            {...(flow === "filled" ?
              {
                actions: <Button variant="secondary" className="w-full" onClick={() => setFlow("waiting")}>Done</Button>
              } :
              { description: "Confirming on Base, usually a few seconds." })}
          >
            {flow === "filled" ? <OutcomeLink href="#approval-request">View on BaseScan</OutcomeLink> : undefined}
          </Outcome>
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
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => setFlow("waiting")}>Done</Button>
          </div>
        ) :
        (
          <div className="grid gap-3">
            <ul className="grid divide-y divide-ink/5 rounded-md bg-g-50 px-3.5">
              {approval.trades.map((each) => (
                <li key={each.trade} className="flex items-center gap-3 py-2.5">
                  <LegChips trade={each} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <b className="text-label font-semibold">{each.trade}</b>
                    <span className="text-label-sm text-g-500 tabular-nums">{each.line}</span>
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
            {/* On a phone, when the two don't fit on one line, each takes a whole line, Approve on top. */}
            <div className="flex flex-wrap items-center justify-end gap-2 max-sm:flex-wrap-reverse max-sm:[&>button]:grow">
              <Button variant="ghost" size="sm" loading={flow === "declining"} disabled={busy} onClick={decline}>
                {together === 0 ? "Decline" : "Decline all"}
              </Button>
              <Button size="sm" disabled={busy} aria-busy={busy || undefined} onClick={approve}>
                {flow === "preparing" || flow === "signing" ? <Spinner size={14} /> : <Icon name="face-id" size={14} />}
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
