import { createFileRoute } from "@tanstack/react-router"
import { IconsPage } from "../../pages/foundations/icons.tsx"

export const Route = createFileRoute("/foundations/icons")({ component: IconsPage })
