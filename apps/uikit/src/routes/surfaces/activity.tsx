import { createFileRoute } from "@tanstack/react-router"
import { ActivityPage } from "../../pages/surfaces/activity.tsx"

export const Route = createFileRoute("/surfaces/activity")({ component: ActivityPage })
