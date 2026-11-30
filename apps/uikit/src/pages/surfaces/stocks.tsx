import { KitPage } from "../../kit/Page.tsx"
import { StockSections } from "./stocks/StockSections.tsx"
import { StocksScreenSection } from "./stocks/StocksScreen.tsx"
import { TradeSections } from "./stocks/TradeSections.tsx"

export function StocksPage() {
  return (
    <KitPage
      title="Stocks and trading"
      intro="Every stock bluechip trades, a stock's page with its price against Chainlink's, and the box to buy or sell it with Face ID, through to the trade's end. Every example here is made up."
    >
      <StocksScreenSection />
      <StockSections />
      <TradeSections />
    </KitPage>
  )
}
