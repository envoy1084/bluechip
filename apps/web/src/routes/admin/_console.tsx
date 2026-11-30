import { createFileRoute, Outlet } from "@tanstack/react-router"
import { AdminConsoleLayout } from "../../features/admin/screens/AdminConsoleLayout.tsx"

// The console's pages need the admin cookie, so they render in the browser.
export const Route = createFileRoute("/admin/_console")({
  ssr: false,
  component: () => (
    <AdminConsoleLayout>
      <Outlet />
    </AdminConsoleLayout>
  )
})
