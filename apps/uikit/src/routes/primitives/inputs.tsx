import { createFileRoute } from "@tanstack/react-router"
import { InputsPage } from "../../pages/primitives/inputs.tsx"

export const Route = createFileRoute("/primitives/inputs")({ component: InputsPage })
