// An agent's Overview tab (`AgentOverviewScreen`): its rules, and beside them trading with it while it can trade
// (`features/intents/components/agent/TradeWithAgent.tsx`), a rebalance for a rebalancer, or done for today.
import type { AgentState } from "@bluechip/ui/bluechip/agent-status"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { UsdcLogo } from "@bluechip/ui/logos/usdc"
import { type ReactNode, useState } from "react"
import { ChangeRows, CHANGES } from "./ChangeRows.tsx"
import type { ExampleAgent } from "./examples.ts"
import { PageSection } from "./frame.tsx"
import { Decided } from "./parts.tsx"

const NAMES: Readonly<Record<string, string>> = {
  NVDA: "Nvidia",
  AAPL: "Apple",
  MSFT: "Microsoft",
  AMD: "AMD",
  TSLA: "Tesla"
}

/**
 * The rules in force, in words, with Edit and Renew while it's active (Renew once it ran out), Save as template, and a
 * change on its way to Base. The app reads the rules as the agent at a glance and a rebalancer's target mix bar
 * above it; the kit leaves both out.
 */
export function RulesSection({ state, updating = false }: {
  readonly state: AgentState
  readonly updating?: boolean
}) {
  const removed = state === "removed"
  return (
    <div className="grid content-start gap-3">
      <PageSection
        title={removed ? "The rules it had" : state === "unlocked" ? "The rules it will lock" : "Its rules"}
        description="What it can and can never do, checked onchain before every trade."
        actions={state === "active" || state === "needs-approval" || state === "paused" || state === "stopped" ?
          (
            <span className="flex flex-wrap items-start gap-2">
              <Button size="sm" variant="secondary">
                <Icon name="face-id" size={14} />Renew
              </Button>
              <Button size="sm" variant="secondary">
                <Icon name="edit" size={14} />Edit rules
              </Button>
            </span>
          ) :
          state === "expired" ?
          (
            <Button size="sm">
              <Icon name="face-id" size={14} />Renew
            </Button>
          ) :
          undefined}
      >
        {removed ? null : (
          <div className="px-0.5">
            <Button variant="ghost" size="sm">
              <Icon name="plus" size={14} />Save as template
            </Button>
          </div>
        )}
      </PageSection>
      {updating ?
        (
          <PageSection title="The change on its way" description="Its new rules take force once Base has them.">
            <div className="overflow-hidden rounded-lg bg-white shadow-e2">
              <ChangeRows changes={CHANGES} />
            </div>
          </PageSection>
        ) :
        null}
    </div>
  )
}

function TradeSide({ children }: { readonly children: ReactNode }) {
  return (
    <PageSection title="Trade with this agent" description="Its rules decide before anything is sent.">
      <div className="grid gap-3.5 rounded-lg bg-white p-[18px] shadow-e2">{children}</div>
    </PageSection>
  )
}

/** Asking the agent for one trade: a stock it may trade, buy or sell, how much, and what its policies would do. */
export function TradeBox({ agent }: { readonly agent: ExampleAgent }) {
  const [side, setSide] = useState<"buy" | "sell">("buy")
  const [symbol, setSymbol] = useState(agent.stocks[0] ?? "NVDA")
  const [amount, setAmount] = useState("150")
  const over = Number(amount) > 100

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
          <label htmlFor="kit-trade-amount" className="text-[13.5px] font-semibold">
            {side === "buy" ? "Buy" : "Sell"} {NAMES[symbol] ?? symbol}
          </label>
          <span className="text-caption text-g-500">{side === "buy" ? "$1,240.00 cash available" : "2.4 shares"}</span>
        </div>
        <InputGroup className="h-auto rounded-[10px] bg-g-50 py-1.5 pr-1.5 pl-2.5 shadow-[inset_0_0_0_1px_rgba(10,11,13,.08)] focus-within:bg-white">
          <InputGroupInput
            id="kit-trade-amount"
            value={amount}
            inputMode="decimal"
            placeholder="0"
            onChange={(event) => setAmount(event.currentTarget.value.replace(/[^\d.]/g, ""))}
            className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums placeholder:text-g-300"
          />
          <Button variant="secondary" size="sm">Max</Button>
          <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] bg-white px-2 text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-g-200)]">
            <UsdcLogo size={20} />USDC
          </span>
        </InputGroup>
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
        <OrderPreviewRow label={side === "buy" ? "Buy" : "Sell"}>
          <TickerChip symbol={symbol} size="sm" />
          {NAMES[symbol] ?? symbol}
        </OrderPreviewRow>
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
        <Decided icon="check-circle" tone="gain">Within its policies, so it sends it itself.</Decided>}

      <Button size="lg">Ask {agent.name} to {side}</Button>
    </TradeSide>
  )
}

/** A rebalancer trades only back to its mix, so it offers a rebalance, which the assistant proposes. */
export function RebalanceNow({ agent }: { readonly agent: ExampleAgent }) {
  return (
    <TradeSide>
      <p className="text-[13.5px] text-g-700">
        {agent.name}{" "}
        trades only back to your target mix. Ask for a rebalance and the assistant shows you the trades first.
      </p>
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
      <p className="text-[13.5px] text-g-700">
        {agent.name}{" "}
        is done for today, so it can't take a trade now. It used all of today's $50 budget, so it waits until 01:00.
      </p>
    </TradeSide>
  )
}

/** The tab: its rules, and the trade side its state allows. */
export function OverviewTab({ agent, state, phone = false }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  /** At a phone's width: one column, the trade side under the rules. */
  readonly phone?: boolean
}) {
  const side = state === "active" || state === "needs-approval" ?
    (agent.rebalances === true ? <RebalanceNow agent={agent} /> : <TradeBox agent={agent} />) :
    state === "stopped" ?
    <DoneForToday agent={agent} /> :
    null

  return (
    <div
      className={side === null || phone
        ? "grid gap-4"
        : "grid items-start gap-4 min-[860px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"}
    >
      <RulesSection state={state} updating={state === "sending"} />
      {side}
    </div>
  )
}
