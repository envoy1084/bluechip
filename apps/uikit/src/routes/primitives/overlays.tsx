import { createFileRoute } from "@tanstack/react-router"
import { OverlaysPage } from "../../pages/primitives/overlays.tsx"

export const Route = createFileRoute("/primitives/overlays")({ component: OverlaysPage })
