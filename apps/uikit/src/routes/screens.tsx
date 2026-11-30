import { createFileRoute } from "@tanstack/react-router"
import { ScreensPage } from "../pages/screens/screens.tsx"

export const Route = createFileRoute("/screens")({ component: ScreensPage })
