import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"
import { AdminUsersScreen } from "../../../features/admin/screens/AdminUsersScreen.tsx"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/admin/_console/users/")({
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search["q"] === "string" && search["q"] !== "" ? { q: search["q"] } : {},
  head: () => pageHead({ title: "Users | Admin" }),
  component: UsersRoute
})

function UsersRoute() {
  const { q } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const onSearch = useCallback(
    (next: string) => void navigate({ search: next === "" ? {} : { q: next }, replace: true }),
    [navigate]
  )
  return <AdminUsersScreen q={q ?? ""} onSearch={onSearch} />
}
