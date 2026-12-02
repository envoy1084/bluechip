import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { useStockLookup } from "../../../../hooks/useStockLookup.ts"
import { specGlance } from "../../../../lib/specGlance.ts"

/** An agent's rules at a glance in a chat card: the same glance as its page, sunk into the card. */
export function SpecGlance({ spec }: Readonly<{ spec: AgentSpec }>) {
  const { nameOf } = useStockLookup()
  return <AgentGlance {...specGlance(spec, nameOf)} tone="well" />
}
