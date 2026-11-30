import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { AgentCard } from "@bluechip/ui/bluechip/agent-card"
import { agentGlance } from "../../model/agentGlance.ts"

/** An agent's limits at a glance, from its policies: its stocks, which way it trades, and its three numbers. */
export function SpecGlance({ spec }: Readonly<{ spec: AgentSpec }>) {
  const glance = agentGlance(spec)
  return (
    <AgentCard
      layout="glance"
      stocks={glance.stocks}
      {...(glance.direction === null ? {} : { direction: glance.direction })}
      stats={glance.stats}
    />
  )
}
