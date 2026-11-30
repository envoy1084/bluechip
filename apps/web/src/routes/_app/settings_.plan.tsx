import { createFileRoute } from "@tanstack/react-router"
import { PlanScreen } from "../../features/settings/screens/PlanScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/plan")({
  head: () => pageHead({ title: "Your plan" }),
  component: PlanScreen
})
