import { createFileRoute } from "@tanstack/react-router"
import { AdminFeedbackScreen } from "../../../features/admin/screens/AdminFeedbackScreen.tsx"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/admin/_console/feedback")({
  head: () => pageHead({ title: "Feedback | Admin" }),
  component: AdminFeedbackScreen
})
