import { createFileRoute } from "@tanstack/react-router"
import { LandingPage } from "../../pages/surfaces/landing.tsx"

export const Route = createFileRoute("/surfaces/landing")({ component: LandingPage })
