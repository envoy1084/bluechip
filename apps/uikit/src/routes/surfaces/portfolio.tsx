import { createFileRoute } from "@tanstack/react-router"
import { PortfolioPage } from "../../pages/surfaces/portfolio.tsx"

export const Route = createFileRoute("/surfaces/portfolio")({ component: PortfolioPage })
