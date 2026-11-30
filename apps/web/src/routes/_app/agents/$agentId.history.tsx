import { createFileRoute } from "@tanstack/react-router"
import { AgentHistoryScreen } from "../../../features/agents/screens/AgentTabScreens.tsx"
import { AgentTradeById } from "../../../features/intents/components/agent/AgentTradeById.tsx"

export const Route = createFileRoute("/_app/agents/$agentId/history")({
  component: () => <AgentHistoryScreen Trade={AgentTradeById} />
})
