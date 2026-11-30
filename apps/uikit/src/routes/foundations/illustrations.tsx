import { createFileRoute } from "@tanstack/react-router"
import { IllustrationsPage } from "../../pages/foundations/illustrations.tsx"

export const Route = createFileRoute("/foundations/illustrations")({ component: IllustrationsPage })
