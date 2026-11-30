// The stocks surface's market pieces one by one: the stock row, its sparkline, prices and changes, the market pill,
// the ticker chip and a stock's header.
import { Price, PriceChange } from "@bluechip/ui/bluechip/price-change"
import { Sparkline } from "@bluechip/ui/bluechip/sparkline"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { dayOf, stockOf, STOCKS } from "../money/examples.ts"
import { NVIDIA } from "./examples.ts"
import { MarketPill, StockHeader, StockListRow, StockRowSkeleton } from "./StockParts.tsx"

const tesla = stockOf("TSLA")
const apart = stockOf("GOOGL")

export function StockSections() {
  return (
    <>
      <KitSection
        name="Stock row"
        purpose="One stock in a list: its chip and name, a line under it, a sparkline between from small screens up, and its price, value or change at the end, leading to its page."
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
                    {STOCKS.slice(0, 3).map((stock) => <StockListRow key={stock.symbol} stock={stock} />)}
                  </div>
                </InContext>
              )
            },
            {
              label: "Apart from Chainlink",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <StockListRow stock={apart} />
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
            }
          ]}
        />
        <UsageNote
          when="Every list of stocks: the stocks page (size md, with the day's sparkline), home's movers and the portfolio's lines (size sm). The session is said once, by the page's market pill, never per row."
          props={[
            ["detail", "The line under the name: what you hold, or Chainlink's price when it's over 0.1% apart."],
            ["aside", "A sparkline, shown from small screens up."],
            ["trailing", "A Price, a PriceChange or a profit."],
            ["size", "sm in a card's list, md in a page's list."]
          ]}
          copy={["\"Chainlink $317.31, 0.3% apart\".", "\"No price\" when there's none."]}
        />
      </KitSection>

      <KitSection
        name="Sparkline"
        purpose="A series in a few dozen pixels: a stock's past day in the list, your money's last 7 days on home. Green up, red down, grey flat; a dot on the latest value."
        source="@bluechip/ui/bluechip/sparkline"
        usedIn={["stocks", "home", "assistant"]}
      >
        <StateSwitch
          states={[
            {
              label: "Up",
              render: () => (
                <InContext>
                  <Sparkline values={dayOf(NVIDIA)} width={88} height={28} label="Past day" />
                </InContext>
              )
            },
            {
              label: "Down",
              render: () => (
                <InContext>
                  <Sparkline values={dayOf(tesla)} width={88} height={28} label="Past day" />
                </InContext>
              )
            },
            {
              label: "With area",
              render: () => (
                <InContext>
                  <Sparkline values={dayOf(NVIDIA)} width={148} height={44} area label="Your money over 7 days, up" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Beside a number it explains, never alone. With fewer than two points, keep an empty slot of the same size so the row doesn't move."
          props={[
            ["values", "The series, oldest first."],
            ["area", "A soft fill under the line, for the money card."],
            ["label", "What it is and its trend."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Price change"
        purpose="A move in percent, with its dollars first when known, coloured by direction; and Price, a price with its change that flashes the way it moved."
        source="@bluechip/ui/bluechip/price-change"
        usedIn={["stocks", "home", "portfolio", "assistant"]}
      >
        <StateSwitch
          states={[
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
            },
            {
              label: "Price, stacked",
              render: () => (
                <InContext>
                  <Price price={NVIDIA.price} change={NVIDIA.change} size="sm" layout="stacked" />
                </InContext>
              )
            },
            {
              label: "Price, large",
              render: () => (
                <InContext>
                  <Price price={NVIDIA.price} change={NVIDIA.change} size="xl" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="PriceChange for any move (today's, a return); Price for a stock's price with its change: stacked and small at a row's end, xl at the top of a stock's page."
          copy={["\"+$88.12 (+2.31%)\", with a true minus sign: \"−3.12%\".", "Zero reads \"0.00%\"."]}
        />
      </KitSection>

      <KitSection
        name="Market status"
        purpose="Whether US stocks trade right now, as a pill that opens its explainer: open until today's close, an extended session, or prices paused for a weekend or a holiday."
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
          when="Once per page, beside the list's title or under a stock's name; nothing until the status is known, so a page never shows a wrong state."
          props={[
            ["state", "open, extended or paused, from the server's session."],
            ["closesAt / opensAt / resumesAt", "The time the pill and its explainer say."],
            ["session", "The extended session's name: Pre-market, After hours, Overnight."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Ticker chip"
        purpose="A stock's symbol in its brand's colours, or USDC for cash: the mark every stock is known by across the app."
        source="@bluechip/ui/bluechip/ticker-chip"
        usedIn={["stocks", "portfolio", "activity", "agents", "automations", "assistant"]}
      >
        <InContext>
          <div className="flex flex-wrap items-center gap-3">
            <TickerChip symbol="NVDA" size="sm" />
            <TickerChip symbol="AAPL" size="md" />
            <TickerChip symbol="TSLA" size="lg" />
            <TickerChip symbol="USDC" size="sm" />
          </div>
        </InContext>
        <UsageNote when="sm in a row or a summary, md leading an activity item, lg at the top of a stock's page. Decorative (aria-hidden) where the name is said beside it." />
      </KitSection>

      <KitSection
        name="Stock header"
        purpose="Who the stock is, its market price and 24-hour move, the session, and the Chainlink price that quotes are checked against: how fresh it is and how far apart the two are."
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
              label: "Quiet feed",
              render: () => (
                <InContext>
                  <StockHeader stock={NVIDIA} session="extended" quiet />
                </InContext>
              )
            },
            {
              label: "Paused",
              render: () => (
                <InContext>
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
        <UsageNote
          when="At the top of a stock's page, under the paused-prices banner when there is one."
          copy={[
            "\"Chainlink $182.36, 0.0% apart, updated 1 min ago\".",
            "Live, Paused, Not updating.",
            "\"Last trade 19:58\" once the feed has gone quiet."
          ]}
        />
      </KitSection>
    </>
  )
}
