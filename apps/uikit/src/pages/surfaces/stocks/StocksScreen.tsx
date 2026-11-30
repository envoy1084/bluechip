// The stocks list (`features/stocks/screens/StocksScreen.tsx`) and a stock's page (`StockScreen.tsx`), as the web app
// lays them out, in their main states.
import { HoldingDetail } from "@bluechip/ui/bluechip/holding-detail"
import { PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { cn } from "@bluechip/ui/lib/cn"
import { companyLogos } from "@bluechip/ui/logos/company"
import { KitSection } from "../../../kit/Page.tsx"
import { AppScreen, IllustratedEmpty, ListCardHeader, LoadProblem } from "../money/AppScreen.tsx"
import { type ExampleStock, priceRanges, STOCKS } from "../money/examples.ts"
import { ScreenSwitch } from "../money/ScreenSwitch.tsx"
import { HELD_SHARES, NVIDIA } from "./examples.ts"
import {
  MarketPill,
  PricesPausedBanner,
  type Session,
  StockHeader,
  StockListRow,
  StockRowSkeleton
} from "./StockParts.tsx"
import { TradeBox, type TradeScenario } from "./TradeBox.tsx"

/** Every stock bluechip trades, with its past day and price. */
export function StocksList({ loading = false, failed = false, phone = false }: {
  readonly loading?: boolean
  readonly failed?: boolean
  readonly phone?: boolean
}) {
  return (
    <AppScreen title="Stocks" width="wide" phone={phone}>
      <div className="mx-auto grid w-full max-w-[820px] gap-3.5">
        <section
          aria-label="Stocks on bluechip"
          aria-busy={loading}
          className="overflow-hidden rounded-lg bg-white shadow-e2"
        >
          <ListCardHeader
            id="kit-stocks-title"
            title="Stocks on bluechip"
            actions={loading ? undefined : <MarketPill />}
          />
          <div className="grid">
            {loading ?
              ["a", "b", "c", "d", "e", "f"].map((id) => <StockRowSkeleton key={id} />) :
              failed ?
              <LoadProblem what="the stocks" size="sm" /> :
              STOCKS.map((stock) => <StockListRow key={stock.symbol} stock={stock} />)}
          </div>
        </section>
        <p className="text-center text-label-sm text-g-600">
          These are Coinbase's tokenized US stocks on Base. Each one tracks its stock's price.
        </p>
      </div>
    </AppScreen>
  )
}

/** A stock's page: its price, your holding of it, its history, and the box to buy or sell it. */
export function StockPage({ stock = NVIDIA, session = "open", trade = "empty", held = true, phone = false }: {
  readonly stock?: ExampleStock
  readonly session?: Session
  readonly trade?: TradeScenario
  readonly held?: boolean
  readonly phone?: boolean
}) {
  const CompanyLogo = companyLogos[stock.symbol]

  return (
    <AppScreen
      title={stock.name}
      width="wide"
      phone={phone}
      icon={CompanyLogo === undefined ?
        undefined :
        (
          <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-white shadow-e1 [&_svg]:h-auto [&_svg]:max-h-5 [&_svg]:max-w-6">
            <CompanyLogo />
          </span>
        )}
      sub={<>Stocks / {stock.name}</>}
    >
      <div className="grid gap-4">
        {session === "paused" ? <PricesPausedBanner /> : null}
        <StockHeader stock={stock} session={session} reference={session === "paused" ? "paused" : "live"} />
        <div className={cn("grid items-start gap-4", !phone && "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]")}>
          <div className="grid min-w-0 gap-4">
            <PortfolioChart ranges={priceRanges(stock)} defaultRange="1D" title="Price" />
            {held ?
              (
                <HoldingDetail
                  symbol={stock.symbol}
                  name={stock.name}
                  shares={HELD_SHARES}
                  price={stock.price}
                  dayChangePercent={stock.change}
                  cost={3412.8}
                  weight={26.7}
                  cap={30}
                  agents={[{ id: "agent-steady-growth", name: "Steady Growth" }]}
                  className="w-full max-w-none"
                />
              ) :
              null}
          </div>
          <TradeBox stock={stock} scenario={trade} />
        </div>
      </div>
    </AppScreen>
  )
}

export function StocksScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="The stocks list (every stock bluechip trades, with its past day and price) and a stock's page: its price against Chainlink's, its chart, your holding of it and the box to buy or sell it."
      source="apps/web features/stocks/screens/StockScreen.tsx"
      usedIn={["stocks"]}
    >
      <ScreenSwitch
        states={[
          { label: "Stocks", render: (phone) => <StocksList phone={phone} /> },
          { label: "A stock", render: (phone) => <StockPage phone={phone} trade="quoted" /> },
          { label: "Not held", render: (phone) => <StockPage phone={phone} held={false} stock={STOCKS[1]!} /> },
          { label: "Prices paused", render: (phone) => <StockPage phone={phone} session="paused" trade="paused" /> },
          { label: "Bought", render: (phone) => <StockPage phone={phone} trade="filled" /> },
          { label: "Stocks loading", render: (phone) => <StocksList phone={phone} loading /> },
          {
            label: "Stock loading",
            render: (phone) => (
              <AppScreen title="NVDA" width="wide" phone={phone}>
                <div aria-busy className="grid gap-4">
                  <SkeletonBlock className="h-16 w-64" />
                  <SkeletonBlock className="h-64 w-full" />
                </div>
              </AppScreen>
            )
          },
          { label: "Didn't load", render: (phone) => <StocksList phone={phone} failed /> },
          {
            label: "Not found",
            render: (phone) => (
              <AppScreen title="Stock not found" phone={phone} actions={phone ? undefined : <MarketPill />}>
                <IllustratedEmpty
                  illustration="magnifier"
                  size={120}
                  title="We don't have that stock"
                  action={<Button variant="secondary">See all stocks</Button>}
                >
                  Check the symbol, or pick one from the list.
                </IllustratedEmpty>
              </AppScreen>
            )
          }
        ]}
      />
    </KitSection>
  )
}
