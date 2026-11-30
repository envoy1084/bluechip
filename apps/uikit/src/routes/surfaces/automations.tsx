import { createFileRoute } from "@tanstack/react-router"
import { AutomationsPage } from "../../pages/surfaces/automations.tsx"

export const Route = createFileRoute("/surfaces/automations")({ component: AutomationsPage })
