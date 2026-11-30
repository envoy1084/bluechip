import { createFileRoute } from "@tanstack/react-router"
import { AdminSignInScreen } from "../../features/admin/screens/AdminSignInScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

// The admin console is never linked from the app and never indexed: no path in its head, so the root's noindex holds.
export const Route = createFileRoute("/admin/signin")({
  ssr: false,
  head: () => pageHead({ title: "Admin sign-in" }),
  component: AdminSignInScreen
})
