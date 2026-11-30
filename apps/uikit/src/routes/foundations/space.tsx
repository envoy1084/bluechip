import { createFileRoute } from "@tanstack/react-router"
import { SpacePage } from "../../pages/foundations/space.tsx"

export const Route = createFileRoute("/foundations/space")({ component: SpacePage })
