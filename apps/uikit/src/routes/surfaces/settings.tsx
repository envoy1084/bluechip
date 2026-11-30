import { createFileRoute } from "@tanstack/react-router"
import { SettingsPage } from "../../pages/surfaces/settings.tsx"

export const Route = createFileRoute("/surfaces/settings")({ component: SettingsPage })
