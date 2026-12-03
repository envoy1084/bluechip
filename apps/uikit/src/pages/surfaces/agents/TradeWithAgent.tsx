// Trading with an agent from its page (`features/intents/components/agent/TradeWithAgent.tsx`): a trade box, a
// rebalance for a rebalancer, or done for today.
import type { LaneTrade } from "@bluechip/ui/bluechip/lane-queue"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import type { ExampleAgent } from "./examples.ts"
import { Decided } from "./parts.tsx"

const NAMES: Readonly<Record<string, string>> = {
  NVDA: "Nvidia",
  AAPL: "Apple",
  MSFT: "Microsoft",
  AMD: "AMD",
  TSLA: "Tesla"
}

/** The example agent's trades in line, the one going out first. */
export const IN_LINE: ReadonlyArray<LaneTrade> = [
  { id: "1", title: "Buy $50 of Nvidia", status: "sending" },
  { id: "2", title: "Sell $20 of AMD", status: "waiting", detail: "Waiting for shares, tries again at 14:35" },
  { id: "3", title: "Buy $30 of Apple", status: "queued" }
]

function TradeSide({ children }: { readonly children: ReactNode }) {
  return (
    <PageSection title="Trade with this agent" description="Its rules decide before anything is sent." level="h3">
      <div className="grid gap-3.5 rounded-lg bg-white p-[18px] shadow-e2">{children}</div>
    </PageSection>
  )
}

/** Asking the agent for one trade: a stock it may trade, buy or sell, how much, and what its rules would do. */
export function TradeBox({ agent }: { readonly agent: ExampleAgent }) {
  const [side, setSide] = useState<"buy" | "sell">("buy")
  const [symbol, setSymbol] = useState(agent.stocks[0] ?? "NVDA")
  const [amount, setAmount] = useState("150")
  const [asked, setAsked] = useState<"idle" | "busy" | "done">("idle")
  const over = Number(amount) > 100
  // The example's cash and shares: an amount over them, or a buy under $1, isn't asked for.
  const problem = side === "buy" && Number(amount) > 1240 ?
    "That's more than your cash." :
    side === "sell" && Number(amount) > 437 ?
    "That's more than you have." :
    side === "buy" && Number(amount) > 0 && Number(amount) < 1 ?
    "The smallest trade is $1." :
    null
  const name = NAMES[symbol] ?? symbol

  const ask = () => {
    setAsked("busy")
    setTimeout(() => setAsked("done"), 700)
    setTimeout(() => setAsked("idle"), 2200)
  }

  return (
    <TradeSide>
      <Tabs
        variant="segmented"
        value={side}
        onValueChange={(value) => setSide(value as "buy" | "sell")}
        className="justify-self-start"
      >
        <TabsList
          aria-label="Buy or sell"
          className="[&_[role=tab]]:h-[26px] [&_[role=tab]]:px-2.5 [&_[role=tab]]:text-label-sm"
        >
          <TabsTab value="buy">Buy</TabsTab>
          <TabsTab value="sell">Sell</TabsTab>
        </TabsList>
      </Tabs>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-[13.5px] font-semibold">Stock</legend>
        <div className="flex flex-wrap gap-1.5">
          {agent.stocks.map((stock) => (
            <button
              key={stock}
              type="button"
              aria-pressed={symbol === stock}
              onClick={() => setSymbol(stock)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-[10px] py-1 pr-3 pl-1 text-[13.5px] font-medium shadow-[inset_0_0_0_1px_var(--color-g-200)] transition-[background,box-shadow] duration-fast ease-brand hover:bg-g-50",
                symbol === stock && "bg-blue-50 shadow-[inset_0_0_0_1.5px_var(--color-blue)] hover:bg-blue-50"
              )}
            >
              <TickerChip symbol={stock} size="sm" />
              {NAMES[stock] ?? stock}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`trade-amount-${agent.id}`} className="text-[13.5px] font-semibold">
            {side === "buy" ? "Buy" : "Sell"} {name}
          </label>
          <span className="text-caption text-g-500">{side === "buy" ? "$1,240.00 cash" : "2.4 shares"}</span>
        </div>
        <InputGroup className="h-auto rounded-[10px] bg-g-50 py-1.5 pr-1.5 pl-2.5 shadow-[inset_0_0_0_1px_rgba(10,11,13,.08)] focus-within:bg-white">
          <InputGroupInput
            id={`trade-amount-${agent.id}`}
            value={amount}
            inputMode="decimal"
            placeholder="0"
            onChange={(event) => setAmount(event.currentTarget.value.replace(/[^\d.]/g, ""))}
            className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums placeholder:text-g-300"
          />
          <Button variant="secondary" size="sm" onClick={() => setAmount(side === "buy" ? "1240" : "437")}>
            Max
          </Button>
        </InputGroup>
        {problem === null ? null : <span className="text-caption text-loss">{problem}</span>}
        {side === "buy" ?
          (
            <fieldset aria-label="Quick amounts" className="flex flex-wrap gap-1.5">
              {[50, 100, 150].map((quick) => (
                <Button
                  key={quick}
                  variant="secondary"
                  size="xs"
                  onClick={() => setAmount(String(quick))}
                >
                  ${quick}
                </Button>
              ))}
            </fieldset>
          ) :
          null}
      </div>

      <OrderPreview>
        <OrderPreviewRow label={side === "buy" ? "You pay" : "You sell"}>
          ${Number(amount || 0).toFixed(2)}
        </OrderPreviewRow>
        <OrderPreviewRow label="Price">$182.40 a share</OrderPreviewRow>
        <OrderPreviewRow label="Fair price check">
          <FairPriceCheck>Within 1%</FairPriceCheck>
        </OrderPreviewRow>
      </OrderPreview>

      {over ?
        <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided> :
        <Decided icon="check-circle" tone="gain">Within its rules, so it sends it itself.</Decided>}

      <Button
        size="lg"
        loading={asked === "busy"}
        disabled={Number(amount || 0) === 0 || problem !== null}
        onClick={ask}
      >
        <TextMorph>{asked === "done" ? `Asked ${agent.name}` : `Ask ${agent.name} to ${side}`}</TextMorph>
      </Button>
    </TradeSide>
  )
}

/** Before your cash and shares are read the box waits; if they can't be, it says so with a retry. */
export function TradeBoxWaiting({ failed }: { readonly failed: boolean }) {
  return (
    <TradeSide>
      {failed ?
        <LoadProblem what="your cash and shares" onRetry={() => undefined} size="sm" /> :
        (
          <div aria-busy className="grid gap-3.5">
            <SkeletonBlock className="h-[26px] w-[110px]" />
            <SkeletonBlock className="h-[88px] w-full" />
            <SkeletonBlock className="h-11 w-full" />
          </div>
        )}
    </TradeSide>
  )
}

/** A rebalancer trades only back to its mix, so it offers a rebalance, which the assistant proposes. */
export function RebalanceNow({ agent }: { readonly agent: ExampleAgent }) {
  return (
    <TradeSide>
      <p className="text-[13.5px] text-g-700">{agent.name} only trades back to your target mix.</p>
      <Button size="sm" className="justify-self-start">
        <Icon name="scales" size={14} />Rebalance now
      </Button>
    </TradeSide>
  )
}

/** Done for today: it says until when instead of a trade box. */
export function DoneForToday({ agent }: { readonly agent: ExampleAgent }) {
  return (
    <TradeSide>
      <p className="text-[13.5px] text-g-700">{agent.name} used today's budget. It takes trades again at 01:00.</p>
    </TradeSide>
  )
}
