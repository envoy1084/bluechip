import { createFileRoute } from "@tanstack/react-router"
import { portfolioAtom } from "../../../atoms/portfolio.ts"
import { performanceAtom } from "../../../features/portfolio/atoms/performance.ts"
import { PortfolioScreen } from "../../../features/portfolio/screens/PortfolioScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/portfolio/")({
  head: () => pageHead({ title: "Portfolio" }),
  loader: () => preload([portfolioAtom, performanceAtom]),
  component: PortfolioScreen
})
