import { createFileRoute } from "@tanstack/react-router"
import { agentsAtom } from "../../../atoms/agents.ts"
import { AgentsScreen } from "../../../features/agents/screens/AgentsScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/agents/")({
  head: () => pageHead({ title: "Agents", image: "agents" }),
  loader: () => preload([agentsAtom]),
  component: AgentsScreen
})
