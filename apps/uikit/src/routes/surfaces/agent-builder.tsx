import { createFileRoute } from "@tanstack/react-router"
import { AgentBuilderPage } from "../../pages/surfaces/agent-builder.tsx"

export const Route = createFileRoute("/surfaces/agent-builder")({ component: AgentBuilderPage })
