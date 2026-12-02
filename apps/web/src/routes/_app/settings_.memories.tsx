import { createFileRoute } from "@tanstack/react-router"
import { agentsAtom } from "../../atoms/agents.ts"
import { memoriesAtom } from "../../features/assistant/atoms/assistant.ts"
import { MemoryScreen } from "../../features/assistant/screens/MemoryScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/memories")({
  head: () => pageHead({ title: "Memory", image: "assistant" }),
  loader: () => preload([agentsAtom, memoriesAtom("")]),
  component: MemoryScreen
})
