import { createFileRoute } from "@tanstack/react-router"
import { DataPage } from "../../pages/primitives/data.tsx"

export const Route = createFileRoute("/primitives/data")({ component: DataPage })
