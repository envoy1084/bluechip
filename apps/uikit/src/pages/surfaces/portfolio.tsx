import { Toaster } from "@bluechip/ui/components/toast"
import { KitPage } from "../../kit/Page.tsx"
import { PortfolioSections } from "./portfolio/PortfolioSections.tsx"

export function PortfolioPage() {
  return (
    <KitPage title="Portfolio" intro="Everything you have, and how it's done.">
      <PortfolioSections />
      <Toaster />
    </KitPage>
  )
}
