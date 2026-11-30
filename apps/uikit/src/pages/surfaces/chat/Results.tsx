// What the assistant's read tools found, as compact result cards (`components/results/` in the web's assistant).
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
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
import { Sparkline } from "@bluechip/ui/bluechip/sparkline"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { NIMBUS, ORBIT } from "./examples.ts"

const NVIDIA_DAY = [176.1, 177.4, 176.8, 178.9, 179.6, 178.8, 180.2, 181.0, 180.6, 181.42]

const PROFIT = [0, 12.4, 8.1, 21.6, 30.2, 26.9, 41.3, 52.8]

/** The way from a result to its page: a quiet Open at the card's corner (`OpenLink` in the web). */
export function OpenLink({ label = "Open" }: { readonly label?: string }) {
  return (
    <ButtonLink variant="ghost" size="xs" className="gap-1 text-g-600" render={<ExampleLink />}>
      {label}
      <Icon name="arrow-right" size={14} />
    </ButtonLink>
  )
}

/** One stock as a turn read it: price and day, Chainlink beside the market, and your holding. */
export function StockResult({ state = "ready" }: { readonly state?: ChatResultState }) {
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

/** How you're doing, from the ledger: profit with its shape, realised and unrealised, and the costs. */
export function PerformanceResult() {
  return (
    <ChatResult title="How you're doing" icon="chart-line" action={<OpenLink />}>
      <ChatResultHeadline
        value={<span className="text-gain">+$52.80</span>}
        detail="In all, over 14 trades. Stocks cost $1,204.50, worth $1,231.90 now."
        aside={<Sparkline values={PROFIT} width={88} height={28} tone="up" area />}
      />
      <ChatResultStats>
        <ChatResultStat label="Realised" value="+$25.40" />
        <ChatResultStat label="Unrealised" value="+$27.40" />
        <ChatResultStat label="Fees and slippage" value="$3.12" />
      </ChatResultStats>
    </ChatResult>
  )
}

/** Prices: a few stocks with their day. */
export function PricesResult() {
  const rows = [
    { symbol: "NVDA", name: "Nvidia", price: "$181.42", change: 2.4 },
    { symbol: "AAPL", name: "Apple", price: "$190.62", change: -0.6 },
    { symbol: "TSLA", name: "Tesla", price: "$244.18", change: -3.1 }
  ] as const

  return (
    <ChatResult
      title="Prices"
      icon="chart-up"
      action={<OpenLink label="See all" />}
      footer={<span className="py-1.5 text-caption text-g-500">And 9 more</span>}
    >
      <ChatResultRows aria-label="Prices">
        {rows.map((row) => (
          <ChatResultRow
            key={row.symbol}
            media={<TickerChip symbol={row.symbol} size="sm" />}
            title={row.name}
            detail={row.symbol}
            value={row.price}
            valueDetail={<PriceChange size="sm" value={row.change} />}
          />
        ))}
      </ChatResultRows>
    </ChatResult>
  )
}

/** The day in one card: what it's worth, who traded, and what waits for you. */
export function BriefResult() {
  return (
    <ChatResult
      title="Your day"
      icon="sun"
      action={<OpenLink label="Activity" />}
      footer={<OpenLink label="Review approvals" />}
    >
      <ChatResultHeadline
        value="$4,212.40"
        change={<PriceChange size="sm" value={1.2} amount={49.9} />}
        detail="Since the previous close"
      />
      <ChatResultRows aria-label="What happened">
        <ChatResultRow
          media={<AgentAvatar agentId={NIMBUS.id} size="sm" />}
          title={NIMBUS.name}
          detail="Bought Nvidia twice, $100 in all"
        />
        <ChatResultRow
          media={<Icon name="cash" size={16} className="mx-[5px] text-g-500" />}
          title="Cash"
          detail="1 deposit or withdrawal"
        />
        <ChatResultRow
          media={<TickerChip symbol="AAPL" size="sm" />}
          title="Buy $150.00 of Apple"
          detail={`${ORBIT.name} asked, waiting for your Face ID`}
          valueDetail={<StatusPill tone="pending">Waiting for Face ID</StatusPill>}
        />
      </ChatResultRows>
    </ChatResult>
  )
}

/** A rebalance as one plan: its trades, in steps, with where each stands. */
export function RebalanceResult() {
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
      <ChatCardNote icon="shield">Each trade is decided by its policies, in its own card below.</ChatCardNote>
    </ChatResult>
  )
}

export function ResultSection() {
  return (
    <KitSection
      name="Chat result"
      purpose="What a read tool found, compact under the tool rows: a quiet title with the way to its page, then the few numbers or rows that matter. It shimmers while it's read, and says so in a line when it's empty or failed."
      source="@bluechip/ui/bluechip/chat-result"
      usedIn={["assistant"]}
    >
      <InContext frame="card">
        <StateSwitch
          states={[
            { label: "A stock", render: () => <StockResult /> },
            { label: "How you're doing", render: () => <PerformanceResult /> },
            { label: "Prices", render: () => <PricesResult /> },
            { label: "Your day", render: () => <BriefResult /> },
            { label: "Rebalance", render: () => <RebalanceResult /> },
            { label: "Reading", render: () => <StockResult state="loading" /> },
            { label: "Empty", render: () => <StockResult state="empty" /> },
            { label: "Failed", render: () => <StockResult state="error" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="For what the assistant read, never for something you act on (that's a chat card). One per read tool; a stock read and its facts and results share one card."
        props={[
          ["title, icon, media", "The tool's look: its title and icon, or a ticker chip for a stock."],
          ["state", "ready, loading, empty or error; empty and error show message in a line."],
          ["action", "Open or See all, to the page it read from."],
          ["footer", "And 9 more, when it leaves rows out."]
        ]}
        copy={[
          "Failed says what couldn't be read: Couldn't look up the stock.",
          "Rows are a muted line under their title, with their number at the right."
        ]}
      />
    </KitSection>
  )
}
