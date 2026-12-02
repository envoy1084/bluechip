import { createFileRoute } from "@tanstack/react-router"
import { agentsAtom } from "../../../atoms/agents.ts"
import { automationsAtom } from "../../../features/automations/atoms/automations.ts"
import { AutomationsScreen } from "../../../features/automations/screens/AutomationsScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/automations/")({
  head: () => pageHead({ title: "Automations", image: "automations" }),
  loader: () => preload([agentsAtom, automationsAtom("all")]),
  component: AutomationsScreen
})
