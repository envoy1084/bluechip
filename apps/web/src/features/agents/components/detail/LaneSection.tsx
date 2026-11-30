import type { Agent } from "@bluechip/domain/agents/Agent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { LaneQueue } from "@bluechip/ui/bluechip/lane-queue"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useNow } from "../../../../hooks/useNow.ts"
import { agentLaneAtom } from "../../atoms/agents.ts"
import { laneTrades } from "../../model/laneQueue.ts"

/** Its trades in line on its own lane, the one going out first, each saying why it waits. */
export function LaneSection(
  { agent, nameOf }: Readonly<{ agent: Agent; nameOf: (symbol: StockSymbol) => string }>
) {
  const intents = useAtomValue(agentLaneAtom(agent.id))
  const refresh = useAtomRefresh(agentLaneAtom(agent.id))
  const now = useNow(30_000)

  return (
    <section aria-labelledby={`lane-${agent.id}`} className="grid content-start gap-3">
      <SectionHeader
        id={`lane-${agent.id}`}
        level="h3"
        title="In line"
        description="Its trades go out one at a time, on a line of its own."
      />
      <LaneQueue
        agentName={agent.name}
        trades={AsyncResult.isSuccess(intents) ? laneTrades(intents.value.items, nameOf, now) : []}
        state={AsyncResult.isSuccess(intents) ? "ready" : AsyncResult.isInitial(intents) ? "loading" : "error"}
        onRetry={refresh}
      />
    </section>
  )
}
