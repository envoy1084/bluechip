import { createFileRoute } from "@tanstack/react-router"
import { AgentIdentityScreen } from "../../../features/agents/screens/AgentTabScreens.tsx"

export const Route = createFileRoute("/_app/agents/$agentId/identity")({ component: AgentIdentityScreen })
