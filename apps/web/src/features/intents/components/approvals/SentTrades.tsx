import type { TradeId } from "@bluechip/domain/Ids"
import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { Button } from "@bluechip/ui/components/button"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { tradeAtom } from "../../../../atoms/intents.ts"
import { useStockLookup } from "../../../../hooks/useStockLookup.ts"
import { explorerTxUrl } from "../../../../lib/network.ts"
import { tradeOutcome, tradesOutcome, type TradeStage } from "../../../../lib/tradeOutcome.ts"
import { useLatestIntents } from "../../hooks/useLatestIntent.ts"
import { sentLeg } from "../../model/intentText.ts"

const stageOf = (intent: Intent): TradeStage =>
  intent.status === "filled" || intent.status === "failed" || intent.status === "confirming" ?
    intent.status :
    intent.status === "proposed" || intent.status === "deciding" ?
    "checking" :
    "sending"

/** The transaction on Base that sent a trade: one signature sends its trades together, so one link covers them. */
function TransactionLink({ tradeId }: Readonly<{ tradeId: TradeId }>) {
  const trade = useAtomValue(tradeAtom(tradeId))
  if (AsyncResult.isSuccess(trade) && trade.value.txHash !== null) {
    return <OutcomeLink href={explorerTxUrl(trade.value.txHash)}>View on BaseScan</OutcomeLink>
  }
  // The link's own line, kept while the trade is read, so the card doesn't grow when it arrives.
  return AsyncResult.isInitial(trade)
    ? <OutcomeLink aria-hidden className="invisible">View on BaseScan</OutcomeLink>
    : null
}

/**
 * Trades that go out in one transaction (after your Face ID, or an agent's wave): one outcome for all of them, until
 * each lands, then the transaction on Base.
 */
export function SentTrades(
  { trades, onDone }: Readonly<{ trades: ReadonlyArray<Intent>; onDone?: (() => void) | undefined }>
) {
  const { nameOf } = useStockLookup()
  const latest = useLatestIntents(trades)
  const stages = latest.map(stageOf)
  const text = latest.length === 1 ?
    tradeOutcome(stages[0]!, latest[0]!.leg.side, describeLeg(latest[0]!.leg, nameOf)) :
    tradesOutcome(latest.map((intent, index) => ({ stage: stages[index]!, leg: sentLeg(intent, nameOf) })))
  const settled = stages.every((stage) => stage === "filled" || stage === "failed")

  const filled = latest.find((intent) => intent.status === "filled" && intent.tradeId !== null)

  return (
    <Outcome
      tone={text.tone}
      title={text.title}
      description={text.description}
      actions={settled && onDone !== undefined ?
        <Button variant="secondary" className="w-full" onClick={onDone}>Done</Button> :
        undefined}
    >
      {settled && filled?.tradeId != null ? <TransactionLink tradeId={filled.tradeId} /> : undefined}
    </Outcome>
  )
}
