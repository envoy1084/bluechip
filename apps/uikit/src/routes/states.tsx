import { createFileRoute } from "@tanstack/react-router"
import { StatesPage } from "../pages/states/states.tsx"

export const Route = createFileRoute("/states")({ component: StatesPage })
