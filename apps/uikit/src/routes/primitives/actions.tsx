import { createFileRoute } from "@tanstack/react-router"
import { ActionsPage } from "../../pages/primitives/actions.tsx"

export const Route = createFileRoute("/primitives/actions")({ component: ActionsPage })
