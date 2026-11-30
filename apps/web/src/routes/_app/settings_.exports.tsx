import { createFileRoute } from "@tanstack/react-router"
import { ExportsScreen } from "../../features/settings/screens/ExportsScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/exports")({
  head: () => pageHead({ title: "Exports" }),
  component: ExportsScreen
})
