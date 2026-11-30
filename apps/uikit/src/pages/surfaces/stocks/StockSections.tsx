// The stocks surface's market pieces: the stock row, a price and its change, the market pill, a stock's header and
// your holding of it.
import { HoldingDetail } from "@bluechip/ui/bluechip/holding-detail"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Price, PriceChange } from "@bluechip/ui/bluechip/price-change"
import { Button } from "@bluechip/ui/components/button"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { stockOf, STOCKS } from "../money/examples.ts"
import { HELD_SHARES, NVIDIA } from "./examples.ts"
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
        purpose="The stock, its price and Chainlink's."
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
              label: "Paused",
              render: () => (
                <InContext className="grid gap-4">
                  <PricesPausedBanner />
                  <StockHeader stock={NVIDIA} session="paused" reference="paused" />
                </InContext>
              )
            },
            {
              label: "Not updating",
              render: () => (
                <InContext>
                  <StockHeader stock={NVIDIA} reference="stale" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["\"Chainlink $182.36, 0.0% apart, updated 1 min ago\"."]} />
      </KitSection>

      <KitSection
        name="Holding detail"
        purpose="What you hold of this stock."
        source="@bluechip/ui/bluechip/holding-detail"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "With return",
              render: () => (
                <InContext>
                  <HoldingDetail
                    {...held}
                    cost={3412.8}
                    cap={30}
                    agents={[{ id: "agent-steady-growth", name: "Steady Growth" }]}
                  />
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
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <HoldingDetail state="loading" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <HoldingDetail state="error" onRetry={() => toast("Trying again")} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["\"27% of your money, 30% at most\".", "\"+$490.77 on $3,412.80 paid\"."]} />
      </KitSection>
    </>
  )
}
