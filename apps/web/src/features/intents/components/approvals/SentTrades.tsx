import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { Button } from "@bluechip/ui/components/button"
import { useStockLookup } from "../../../../hooks/useStockLookup.ts"
import { tradeOutcome, tradesOutcome, type TradeStage } from "../../../../lib/tradeOutcome.ts"
import { useLatestIntents } from "../../hooks/useLatestIntent.ts"
import { sentLeg } from "../../model/intentText.ts"
import { RouteLink } from "../RouteLink.tsx"

const stageOf = (intent: Intent): TradeStage =>
  intent.status === "filled" || intent.status === "failed" || intent.status === "confirming" ?
    intent.status :
    "sending"

/** After Face ID: one outcome for everything it sent, until each trade lands, then how each filled one was routed. */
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

  return (
    <div className="grid gap-3">
      <Outcome
        tone={text.tone}
        title={text.title}
        description={text.description}
        actions={settled && onDone !== undefined ?
          <Button variant="secondary" className="w-full" onClick={onDone}>Done</Button> :
          undefined}
      />
      {latest.map((intent) =>
        intent.status === "filled" && intent.tradeId !== null ?
          (
            <p key={intent.id} className="flex flex-wrap items-center gap-x-1.5 text-label-sm text-g-600">
              {latest.length > 1 ? <span className="font-semibold">{nameOf(intent.leg.symbol)}</span> : null}
              <RouteLink id={intent.id} tradeId={intent.tradeId} />
            </p>
          ) :
          null
      )}
    </div>
  )
}
