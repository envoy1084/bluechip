import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { AgentButterfly } from "../../../../components/AgentButterfly.tsx"
import { useStockLookup } from "../../../../hooks/useStockLookup.ts"
import { describeTrades } from "../../../../lib/tradeOutcome.ts"
import { useApproveIntent } from "../../hooks/useApproveIntent.ts"
import { sentLeg } from "../../model/intentText.ts"
import { ApprovalBody } from "./ApprovalBody.tsx"

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/**
 * An agent's trade waiting for you, as a card on the approvals page and in the sheet: who asks and what, then the
 * shared approval body (every trade sent with it, why, its deadline, Approve or Decline).
 */
export function ApprovalRequest(
  { intent: asked, together, agentName, now, shortcuts, onHandled, onReleased, onDone }: Readonly<{
    intent: Intent
    together: ReadonlyArray<Intent>
    agentName: string
    now: Date
    /** A approves and D declines, anywhere in the scope it's in. */
    shortcuts: boolean
    /** Approve or Decline was pressed: keep the card until Done. */
    onHandled: () => void
    /** Nothing was sent after all: the card need not be kept. */
    onReleased: () => void
    onDone: () => void
  }>
) {
  const approval = useApproveIntent(asked, together)
  const { nameOf } = useStockLookup()
  const trades = [approval.intent, ...together]
  const trade = trades.length === 1 ?
    describeLeg(approval.intent.leg, nameOf) :
    describeTrades(trades.map((intent) => sentLeg(intent, nameOf)))
  const title = approval.flow.status === "declined" ?
    `You declined: ${lowerFirst(trade)}` :
    approval.flow.status === "approved" ?
    `You approved: ${lowerFirst(trade)}` :
    `${agentName} wants to ${lowerFirst(trade)}`

  return (
    <section aria-label={title} className="grid gap-3.5 rounded-lg bg-white px-[18px] py-4 shadow-e2">
      <div className="flex items-center gap-3">
        <AgentButterfly agentId={asked.agentId ?? asked.id} size="lg" status="waiting" />
        {/* A sentence of content, not a state label: it wraps on a phone, where a morph's letters can't. */}
        <b className="min-w-0 flex-1 text-[15px] font-semibold tracking-[-0.01em]">{title}</b>
      </div>
      <ApprovalBody
        approval={approval}
        together={together}
        now={now}
        shortcuts={shortcuts}
        onHandled={onHandled}
        onReleased={onReleased}
        onDone={onDone}
      />
    </section>
  )
}
