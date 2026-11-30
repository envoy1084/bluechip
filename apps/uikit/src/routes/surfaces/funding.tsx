import { createFileRoute } from "@tanstack/react-router"
import { FundingPage } from "../../pages/surfaces/funding.tsx"

export const Route = createFileRoute("/surfaces/funding")({ component: FundingPage })
