import { createFileRoute } from "@tanstack/react-router"
import { AdminEnrollScreen } from "../../features/admin/screens/AdminEnrollScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

// An invite's link from `bin/admin.ts invite`: `/admin/enroll?code=…`.
export const Route = createFileRoute("/admin/enroll")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { code?: string } =>
    typeof search["code"] === "string" && search["code"] !== "" ? { code: search["code"] } : {},
  head: () => pageHead({ title: "Admin invite" }),
  component: EnrollRoute
})

function EnrollRoute() {
  const { code } = Route.useSearch()
  return <AdminEnrollScreen code={code} />
}
