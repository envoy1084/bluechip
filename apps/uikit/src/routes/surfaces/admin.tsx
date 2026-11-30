import { createFileRoute } from "@tanstack/react-router"
import { AdminPage } from "../../pages/surfaces/admin.tsx"

export const Route = createFileRoute("/surfaces/admin")({ component: AdminPage })
