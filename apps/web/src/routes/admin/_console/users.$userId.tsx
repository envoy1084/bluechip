import type { UserId } from "@bluechip/domain/Ids"
import { createFileRoute } from "@tanstack/react-router"
import { AdminUserScreen } from "../../../features/admin/screens/AdminUserScreen.tsx"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/admin/_console/users/$userId")({
  head: () => pageHead({ title: "User | Admin" }),
  component: UserRoute
})

function UserRoute() {
  const { userId } = Route.useParams()
  return <AdminUserScreen userId={userId as UserId} />
}
