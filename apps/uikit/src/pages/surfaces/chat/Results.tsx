// What the assistant's read tools found, as compact result cards (`components/results/` in the web's assistant).
import { AllocationBar, AllocationCompare } from "@bluechip/ui/bluechip/allocation-bar"
import { ChatCardNote } from "@bluechip/ui/bluechip/chat-card"
import {
  ChatResult,
  ChatResultHeadline,
  ChatResultRow,
  ChatResultRows,
  ChatResultStat,
  type ChatResultState,
  ChatResultStats
} from "@bluechip/ui/bluechip/chat-result"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { ResearchCard } from "@bluechip/ui/bluechip/research-card"
import { Sparkline } from "@bluechip/ui/bluechip/sparkline"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { CITATIONS, RESEARCH_QUERY } from "./examples.ts"

const NVIDIA_DAY = [176.1, 177.4, 176.8, 178.9, 179.6, 178.8, 180.2, 181.0, 180.6, 181.42]

/** The way from a result to its page: a quiet Open at the card's corner (`OpenLink` in the web). */
function OpenLink({ label = "Open" }: { readonly label?: string }) {
  return (
    <ButtonLink variant="ghost" size="xs" className="gap-1 text-g-600" render={<ExampleLink />}>
      {label}
      <Icon name="arrow-right" size={14} />
    </ButtonLink>
  )
}

/** One stock as a turn read it: price and day, Chainlink beside the market, and your holding. */
function StockResult({ state = "ready" }: { readonly state?: ChatResultState }) {
  return (
    <ChatResult
      title="Nvidia"
      icon="stocks"
      media={<TickerChip symbol="NVDA" size="sm" />}
      state={state}
      action={<OpenLink />}
      message={state === "error" ?
        "Couldn't look up the stock. Base didn't answer in time, so ask again." :
        "No price right now."}
    >
      <ChatResultHeadline
        value="$181.42"
        change={<PriceChange size="sm" value={2.4} />}
        detail="A share, since the previous close"
        aside={<Sparkline values={NVIDIA_DAY} width={88} height={28} label="Past day" />}
      />
      <ChatResultStats>
        <ChatResultStat label="Market" value="$181.42" />
        <ChatResultStat label="Chainlink" value="$181.24" />
        <ChatResultStat label="Apart" value="0.10%" />
      </ChatResultStats>
      <ChatResultRows aria-label="Your holding">
        <ChatResultRow
          media={<TickerChip symbol="NVDA" size="sm" />}
          title="You hold 2.4810 shares"
          detail="Bought for $412.30"
          value="$450.10"
          valueDetail={<PriceChange size="sm" value={9.17} />}
        />
      </ChatResultRows>
    </ChatResult>
  )
}

/** Your portfolio as a turn read it: what it's worth, its mix, and the biggest holdings. */
function PortfolioResult() {
  return (
    <ChatResult title="Your portfolio" icon="portfolio" action={<OpenLink />}>
      <ChatResultHeadline
        value="$4,212.40"
        change={<PriceChange size="sm" value={1.2} amount={49.9} />}
        detail="Since the previous close"
      />
      <AllocationBar
        label="Your mix"
        parts={[
          { id: "NVDA", label: "Nvidia", percent: 46 },
          { id: "AAPL", label: "Apple", percent: 22 },
          { id: "MSFT", label: "Microsoft", percent: 10 },
          { id: "cash", label: "Cash", percent: 22 }
        ]}
      />
      <ChatResultRows aria-label="Biggest holdings">
        <ChatResultRow
          media={<TickerChip symbol="NVDA" size="sm" />}
          title="Nvidia"
          detail="10.68 shares"
          value="$1,937.70"
          valueDetail={<PriceChange size="sm" value={2.4} />}
        />
        <ChatResultRow
          media={<TickerChip symbol="AAPL" size="sm" />}
          title="Apple"
          detail="4.86 shares"
          value="$926.40"
          valueDetail={<PriceChange size="sm" value={-0.6} />}
        />
      </ChatResultRows>
    </ChatResult>
  )
}

/** What an agent used of its limits today, as small rings; a trade moves them so the amounts roll. */
function UsageResult() {
  const [trades, setTrades] = useState(2)

  return (
    <ChatResult title="Today's usage" icon="timer" action={<OpenLink />}>
      <div className="flex flex-wrap justify-around gap-3">
        <UsageMeter
          variant="ring"
          size="sm"
          label="Spent today"
          used={trades * 50}
          limit={250}
          format={(value) => `$${Math.round(value)}`}
          detail="of $250"
        />
        <UsageMeter variant="ring" size="sm" label="Trades today" used={trades} limit={5} detail="of 5" />
        <UsageMeter variant="ring" size="sm" label="Lost to prices" used={0.4} limit={null} detail="No limit" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-label-sm text-g-500">Starts again at 01:00, midnight UTC, in 9 h</p>
        <Button variant="secondary" size="xs" onClick={() => setTrades(trades >= 5 ? 0 : trades + 1)}>
          {trades >= 5 ? "Reset" : "Trade $50"}
        </Button>
      </div>
    </ChatResult>
  )
}

/** A rebalance as one plan: its trades, in steps, with where each stands, and the mix before and after. */
function RebalanceResult() {
  const legs = [
    { symbol: "NVDA", title: "Sell $120.00 of Nvidia", step: "Sent in step 1", pill: ["positive", "Filled"] },
    { symbol: "AAPL", title: "Buy $80.00 of Apple", step: "Goes in step 2", pill: ["neutral", "Asked"] },
    { symbol: "MSFT", title: "Buy $40.00 of Microsoft", step: "Goes in step 2", pill: ["neutral", "Asked"] }
  ] as const

  return (
    <ChatResult title="Rebalance" icon="scales" action={<OpenLink />}>
      <p className="text-label-sm text-g-500">Nimbus's plan, 3 trades back to its mix</p>
      <ChatResultRows aria-label="Its trades">
        {legs.map((leg) => (
          <ChatResultRow
            key={leg.symbol}
            media={<TickerChip symbol={leg.symbol} size="sm" />}
            title={leg.title}
            detail={
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                {leg.step}
                <StatusPill tone={leg.pill[0]}>{leg.pill[1]}</StatusPill>
              </span>
            }
            wrap
          />
        ))}
      </ChatResultRows>
      <AllocationCompare
        changes={[
          { id: "NVDA", label: "Nvidia", before: 46, after: 38 },
          { id: "AAPL", label: "Apple", before: 22, after: 27 },
          { id: "MSFT", label: "Microsoft", before: 10, after: 13 },
          { id: "cash", label: "Cash", before: 22, after: 22 }
        ]}
      />
      <ChatCardNote icon="shield">
        Each step goes out as one transaction, checked against its rules, below.
      </ChatCardNote>
    </ChatResult>
  )
}

export function ResultSection() {
  return (
    <KitSection
      name="Chat result"
      purpose="What a read tool found, under its tool rows."
      source="@bluechip/ui/bluechip/chat-result"
      usedIn={["assistant"]}
    >
      <InContext frame="card">
        <StateSwitch
          states={[
            { label: "A stock", render: () => <StockResult /> },
            { label: "Portfolio", render: () => <PortfolioResult /> },
            { label: "Agent usage", render: () => <UsageResult /> },
            { label: "Rebalance", render: () => <RebalanceResult /> },
            { label: "Web pages", render: () => <ResearchCard query={RESEARCH_QUERY} citations={CITATIONS} /> },
            { label: "Reading", render: () => <StockResult state="loading" /> },
            { label: "Failed", render: () => <StockResult state="error" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="For what was read, not acted on"
        props={[
          ["title, icon, media", "The tool's look, or a ticker chip for a stock."],
          ["state", "ready, loading, empty or error, with message."],
          ["action", "Open or See all, to the page it read from."]
        ]}
        copy={["Failed says what couldn't be read: Couldn't look up the stock."]}
      />
    </KitSection>
  )
}
