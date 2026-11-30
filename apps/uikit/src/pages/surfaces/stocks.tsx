import { Toaster } from "@bluechip/ui/components/toast"
import { KitPage } from "../../kit/Page.tsx"
import { StockSections } from "./stocks/StockSections.tsx"
import { TradeSections } from "./stocks/TradeSections.tsx"

export function StocksPage() {
  return (
    <KitPage title="Stocks and trading" intro="Every stock bluechip trades, and how you buy or sell one.">
      <StockSections />
      <TradeSections />
      <Toaster />
    </KitPage>
  )
}
