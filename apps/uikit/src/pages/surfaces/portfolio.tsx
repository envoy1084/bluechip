import { KitPage } from "../../kit/Page.tsx"
import { PortfolioScreenSection } from "./portfolio/PortfolioScreen.tsx"
import { PortfolioSections } from "./portfolio/PortfolioSections.tsx"

export function PortfolioPage() {
  return (
    <KitPage
      title="Portfolio"
      intro="Everything you have and how it's done: your money and results, the chart, your holdings, what each stock and agent added, your mix and your cash. Every example here is made up."
    >
      <PortfolioScreenSection />
      <PortfolioSections />
    </KitPage>
  )
}
