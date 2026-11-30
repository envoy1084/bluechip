import { createFileRoute } from "@tanstack/react-router"
import { NotificationsPage } from "../../pages/surfaces/notifications.tsx"

export const Route = createFileRoute("/surfaces/notifications")({ component: NotificationsPage })
