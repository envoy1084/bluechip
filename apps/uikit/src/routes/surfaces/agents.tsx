import { createFileRoute } from "@tanstack/react-router"
import { AgentsPage } from "../../pages/surfaces/agents.tsx"

export const Route = createFileRoute("/surfaces/agents")({ component: AgentsPage })
