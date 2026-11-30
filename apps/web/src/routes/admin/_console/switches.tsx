import { createFileRoute } from "@tanstack/react-router"
import { AdminSwitchesScreen } from "../../../features/admin/screens/AdminSwitchesScreen.tsx"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/admin/_console/switches")({
  head: () => pageHead({ title: "Switches | Admin" }),
  component: AdminSwitchesScreen
})
