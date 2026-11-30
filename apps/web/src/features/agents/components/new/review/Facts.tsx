import { SESSION_DAYS } from "@bluechip/domain/agents/Agent"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { formatDollars } from "@bluechip/domain/policies/Format"
import { configOf } from "@bluechip/domain/policies/Policy"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { useState } from "react"
import { dayLabel } from "../../../model/fieldText.ts"

/** How long it runs, when it asks you, and that you can pause it. */
export function Facts({ spec }: Readonly<{ spec: AgentSpec }>) {
  const [until] = useState(() => dayLabel(new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)))
  const askAbove = configOf(spec.policies, tradeSize)?.maxPerTrade
  const facts = [
    ["Runs for", `${SESSION_DAYS} days, until ${until}`],
    ["Asks you", askAbove === undefined ? "Before every trade" : `Before trades over ${formatDollars(askAbove)}`],
    ["You can", "Pause it any time, instantly"]
  ] as const

  return (
    <OrderPreview>
      {facts.map(([term, detail]) => <OrderPreviewRow key={term} label={term}>{detail}</OrderPreviewRow>)}
    </OrderPreview>
  )
}
