import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { createFileRoute } from "@tanstack/react-router"
import { IntentEntry } from "../../../features/activity/components/IntentEntry.tsx"
import { AgentHistoryScreen } from "../../../features/agents/screens/AgentTabScreens.tsx"
import { IntentAction } from "../../../features/intents/components/agent/IntentAction.tsx"
import { IntentRoute } from "../../../features/intents/components/IntentRoute.tsx"

const routeOf = ({ intentId, trade }: { intentId: IntentId | null; trade: { id: TradeId } }) =>
  intentId === null ? null : <IntentRoute id={intentId} tradeId={trade.id} />

const actionOf = (intent: Intent) => <IntentAction intent={intent} />

// The agent's trades as the activity page shows them, with what you can do about each and how each filled one went.
function Trade({ intentId, nameOf }: Readonly<{ intentId: IntentId; nameOf: (symbol: StockSymbol) => string }>) {
  return (
    <IntentEntry
      intentId={intentId}
      nameOf={nameOf}
      routeOf={routeOf}
      actionOf={actionOf}
    />
  )
}

export const Route = createFileRoute("/_app/agents/$agentId/history")({
  component: () => <AgentHistoryScreen Trade={Trade} />
})
