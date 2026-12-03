import type { Card } from "@bluechip/domain/assistant/Card"
import type { RequestId } from "@bluechip/domain/Ids"
import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { TradeWarning } from "@bluechip/domain/trading/Trade"
import { ChatCard } from "@bluechip/ui/bluechip/chat-card"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { TradeApprovalCard } from "@bluechip/ui/bluechip/trade-approval-card"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { PlanQuotes } from "../../../../components/trading/PlanQuotes.tsx"
import { QuoteSummary } from "../../../../components/trading/QuoteSummary.tsx"
import { liveIntentsAtom } from "../../../../lib/api/events.ts"
import { feeLineOf } from "../../../../lib/feeWords.ts"
import type { TradeSide } from "../../../../lib/tradeOutcome.ts"
import { tradeConfirmProblem, tradeProblem } from "../../../../lib/tradeProblem.ts"
import { confirmIntentAtom, prepareIntentAtom } from "../../atoms/assistant.ts"
import { hasExpired, planTitle } from "../../model/cardText.ts"
import type { CardViews } from "./CardViews.ts"

const SIGN_LABEL: Readonly<Record<TradeSide, string>> = {
  buy: "Buy with Face ID",
  sell: "Sell with Face ID",
  switch: "Switch with Face ID"
}

// A plan's trades leave together: one of them on its way or ended means the signature went.
const SENT: ReadonlySet<Intent["status"]> = new Set(["sending", "confirming", "filled", "failed"])

const WARNING: Readonly<Record<TradeWarning, string>> = {
  pricesPaused: "The market is closed, so prices are paused. It trades at the pool's price.",
  marketApart: "The pool's price is further from Chainlink's than usual."
}

/**
 * Your own trade, or a plan of them, prepared for one Face ID, with exactly what each does at its quoted price:
 * nothing happens unless you approve it here, and a plan goes in one transaction, all or nothing, sales first. A
 * request that ran out (after two minutes) is prepared again with a fresh quote when you approve. Once signed, each
 * trade follows Base live.
 */
export function ApprovalCard(
  { card, nameOf, Trade }: Readonly<{ card: Extract<Card, { _tag: "Approval" }> } & CardViews>
) {
  const prepare = useAtomSet(prepareIntentAtom(card.intent.id), { mode: "promise" })
  const confirm = useAtomSet(confirmIntentAtom(card.intent.id), { mode: "promise" })
  const [request, setRequest] = useState(card.request)
  const [signed, setSigned] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The card comes with its trades as they stood; live events move them on while you watch.
  const live = useAtomValue(liveIntentsAtom)
  const { intent, quote } = request
  const plan = [{ intent, quote }, ...request.together]
  const current = plan.map((trade) => live.get(trade.intent.id) ?? trade.intent)
  // The fee the operation pays, as prepared: a plan's one fee, on its larger side.
  const fee = request.fee === null ? null : feeLineOf(request.fee, null)

  // Signed here, in another tab or before you came back: the trades have moved on, so show where they are, a plan
  // sent as one outcome. One that ran out or was declined unsent says so for each.
  if (signed || current.some((trade) => trade.status !== "awaitingSignature")) {
    const sent = signed || current.some((trade) => SENT.has(trade.status))
    return (
      <ChatCard tag={plan.length === 1 ? "Your trade" : "Your trades"} icon="face-id" tone="quiet">
        {sent ?
          <Trade intent={current[0]!} plan={current.slice(1)} nameOf={nameOf} /> :
          (
            <div className="grid gap-4">
              {current.map((trade) => <Trade key={trade.id} intent={trade} nameOf={nameOf} />)}
            </div>
          )}
      </ChatCard>
    )
  }

  const approve = async () => {
    setProblem(null)
    let ready = request
    try {
      if (hasExpired(request.expiresAt)) {
        ready = await prepare({
          params: { id: intent.id },
          payload: { requestId: crypto.randomUUID() as RequestId }
        })
        setRequest(ready)
      }
    } catch (error) {
      setProblem(tradeProblem(error, intent.leg.side))
      throw error
    }

    try {
      await confirm({ id: ready.id, options: ready.options })
      setSigned(true)
    } catch (error) {
      // After Face ID, whether it was sent may not be known yet: the card says what is.
      setProblem(tradeConfirmProblem(error, intent.leg.side).text)
      throw error
    }
  }

  const many = plan.length > 1
  return (
    <TradeApprovalCard
      title={many ? planTitle(plan.map((trade) => trade.intent.leg), nameOf) : describeLeg(intent.leg, nameOf)}
      detail={many ?
        "One Face ID sends them together, all or nothing, each checked against Chainlink's price" :
        "At the pool's price now, checked against Chainlink's"}
      preview={many ?
        (
          <PlanQuotes
            trades={plan.map((trade) => ({ leg: trade.intent.leg, quote: trade.quote }))}
            fee={fee}
            nameOf={nameOf}
          />
        ) :
        <QuoteSummary stock={{ symbol: intent.leg.symbol, name: nameOf(intent.leg.symbol) }} quote={quote} fee={fee} />}
      warnings={request.warnings.map((warning) => WARNING[warning])}
      setsUpAccount={request.deploysAccount}
      problem={problem}
      action={
        <PasskeyButton doneLabel="Sent" errorMessage={null} onAuthenticate={approve}>
          {many ? `Confirm ${plan.length} trades with Face ID` : SIGN_LABEL[intent.leg.side]}
        </PasskeyButton>
      }
    />
  )
}
