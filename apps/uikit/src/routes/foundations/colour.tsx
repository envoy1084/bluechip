import { createFileRoute } from "@tanstack/react-router"
import { ColourPage } from "../../pages/foundations/colour.tsx"

export const Route = createFileRoute("/foundations/colour")({ component: ColourPage })
