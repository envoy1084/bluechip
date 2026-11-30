import { createFileRoute, redirect } from "@tanstack/react-router"

// The console opens on finding a user.
export const Route = createFileRoute("/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/users", replace: true })
  }
})
