// The stocks surface's market pieces: the stock row, a price and its change, the market pill, a stock's header, its
// price chart and your holding of it.
import { HoldingDetail } from "@bluechip/ui/bluechip/holding-detail"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { Price, PriceChange } from "@bluechip/ui/bluechip/price-change"
import { Button } from "@bluechip/ui/components/button"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { stockOf, STOCKS } from "../money/examples.ts"
import { opens } from "../money/opens.ts"
import { HELD_SHARES, NVIDIA, NVIDIA_COSTS_SENTENCE, priceRanges } from "./examples.ts"
import { MarketPill, PricesPausedBanner, StockHeader, StockListRow, StockRowSkeleton } from "./StockParts.tsx"

const tesla = stockOf("TSLA")

/** Nvidia's price, moved by a button, so it rolls and flashes the way it went. */
function MovingPrice() {
  const [price, setPrice] = useState(NVIDIA.price)
  const opened = NVIDIA.price / (1 + NVIDIA.change / 100)
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <Price price={price} change={((price - opened) / opened) * 100} size="xl" />
      <Button variant="secondary" size="sm" onClick={() => setPrice(price * (1 + (Math.random() - 0.5) * 0.02))}>
        <Icon name="refresh" size={14} />New price
      </Button>
    </div>
  )
}

const held = {
  symbol: "NVDA",
  name: NVIDIA.name,
  shares: HELD_SHARES,
  price: NVIDIA.price,
  dayChangePercent: NVIDIA.change,
  weight: 26.7,
  className: "w-full max-w-none"
} as const

export function StockSections() {
  return (
    <>
      <KitSection
        name="Stock row"
        purpose="One stock in a list, leading to its page."
        source="@bluechip/ui/bluechip/stock-row"
        usedIn={["stocks", "home", "portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Priced",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    {STOCKS.slice(0, 4).map((stock) => <StockListRow key={stock.symbol} stock={stock} />)}
                  </div>
                </InContext>
              )
            },
            {
              label: "No price",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <StockListRow stock={tesla} noPrice />
                  </div>
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <StockRowSkeleton />
                    <StockRowSkeleton />
                  </div>
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <LoadProblem what="the stocks" size="sm" onRetry={() => toast("Trying again")} />
                  </div>
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["detail", "Under the name: what you hold, or Chainlink's price when over 0.1% apart."],
            ["aside", "A sparkline, from small screens up."],
            ["trailing", "A Price, a PriceChange or a profit."],
            ["size", "sm in a card, md in a page's list."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Price change"
        purpose="A price that rolls and flashes, and its move."
        source="@bluechip/ui/bluechip/price-change"
        usedIn={["stocks", "home", "portfolio", "assistant"]}
      >
        <StateSwitch
          states={[
            {
              label: "Price",
              render: () => (
                <InContext>
                  <MovingPrice />
                </InContext>
              )
            },
            {
              label: "Up",
              render: () => (
                <InContext>
                  <PriceChange value={NVIDIA.change} amount={88.12} />
                </InContext>
              )
            },
            {
              label: "Down",
              render: () => (
                <InContext>
                  <PriceChange value={tesla.change} amount={-55.62} />
                </InContext>
              )
            },
            {
              label: "Flat",
              render: () => (
                <InContext>
                  <PriceChange value={0} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={["\"+$88.12 (+2.31%)\", with a true minus: \"−3.12%\".", "Zero reads \"0.00%\"."]}
        />
      </KitSection>

      <KitSection
        name="Market status"
        purpose="Whether US stocks trade now; press it for more."
        source="@bluechip/ui/bluechip/market-status"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "Open",
              render: () => (
                <InContext>
                  <MarketPill />
                </InContext>
              )
            },
            {
              label: "Extended",
              render: () => (
                <InContext>
                  <MarketPill session="extended" />
                </InContext>
              )
            },
            {
              label: "Paused",
              render: () => (
                <InContext>
                  <MarketPill session="paused" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["state", "open, extended or paused."],
            ["closesAt / opensAt / resumesAt", "The time it says."],
            ["session", "Pre-market, After hours, Overnight."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Stock header"
        purpose="The stock, its price and today's move."
        source="apps/web features/stocks/components/StockHeader.tsx"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "Live",
              render: () => (
                <InContext>
                  <StockHeader stock={NVIDIA} />
                </InContext>
              )
            },
            {
              label: "Feed gone quiet",
              render: () => (
                <InContext>
                  <StockHeader stock={NVIDIA} price="quiet" />
                </InContext>
              )
            },
            {
              label: "Paused",
              render: () => (
                <InContext className="grid gap-4">
                  <PricesPausedBanner />
                  <StockHeader stock={NVIDIA} />
                </InContext>
              )
            },
            {
              label: "No price",
              render: () => (
                <InContext>
                  <StockHeader stock={NVIDIA} price="none" />
                </InContext>
              )
            },
            {
              label: "Not found",
              render: () => (
                <InContext>
                  <IllustratedEmpty
                    illustration="magnifier"
                    size={120}
                    title="We don't have that stock"
                    action={<Button variant="secondary" onClick={opens("Stocks")}>See all stocks</Button>}
                  >
                    Check the symbol, or pick one from the list.
                  </IllustratedEmpty>
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={[
            "\"Last trade 19:58\" once the free feed has had no trade for 30 minutes.",
            "Chainlink's price is in the trade box, not here.",
            "\"Prices are paused for the weekend\", or the holiday."
          ]}
        />
      </KitSection>

      <KitSection
        name="Price chart"
        purpose="A stock's price over the day, week, month and all time."
        source="@bluechip/ui/bluechip/portfolio-chart"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "Loaded",
              render: () => (
                <InContext>
                  <PortfolioChart ranges={priceRanges(NVIDIA)} defaultRange="1D" title="Price" />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <PortfolioChart ranges={priceRanges(NVIDIA)} defaultRange="1D" title="Price" loading />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["ranges", "1D, 1W, 1M and All; the day ends at the live price, with the header's change."],
            ["defaultRange", "1D."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Holding detail"
        purpose="What you hold of this stock, and what its trades cost."
        source="@bluechip/ui/bluechip/holding-detail"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "With return",
              render: () => (
                <InContext className="grid gap-2">
                  <HoldingDetail
                    {...held}
                    cost={3412.8}
                    cap={30}
                    agents={[{ id: "agent-steady-growth", name: "Steady Growth" }]}
                  />
                  <p className="px-1 text-label-sm text-g-600">
                    Your trades of {NVIDIA.name} cost {NVIDIA_COSTS_SENTENCE}.
                  </p>
                </InContext>
              )
            },
            {
              label: "No cost yet",
              render: () => (
                <InContext>
                  <HoldingDetail {...held} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={[
            "\"27% of your money, 30% at most\": the most, when one agent alone trades it.",
            "\"+$490.77 on $3,412.80 paid\".",
            "Nothing at all while you hold none, or while your holdings load."
          ]}
        />
      </KitSection>
    </>
  )
}
