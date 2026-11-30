import { createFileRoute } from "@tanstack/react-router"
import { HomePage } from "../../pages/surfaces/home.tsx"

export const Route = createFileRoute("/surfaces/home")({ component: HomePage })
