// Trading with an agent from its page (`features/intents/components/agent/TradeWithAgent.tsx`, `AgentTradeCheck.tsx`,
// `AgentTradeProgress.tsx`, `components/fields/AmountInput.tsx`, `components/trading/QuoteSummary.tsx`, and
// `features/agents/screens/AgentTabScreens.tsx`): a trade box, a rebalance for a rebalancer, or done for today.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Spinner } from "@bluechip/ui/components/spinner"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon } from "@bluechip/ui/icons/icon"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { cn } from "@bluechip/ui/lib/cn"
import { UsdcLogo } from "@bluechip/ui/logos/usdc"
import { type ReactNode, useRef, useState } from "react"
import type { ExampleAgent } from "./examples.ts"
import { Decided } from "./parts.tsx"

const NAMES: Readonly<Record<string, string>> = {
  NVDA: "Nvidia",
  AAPL: "Apple",
  MSFT: "Microsoft",
  AMD: "AMD",
  TSLA: "Tesla"
}

// The example's cash, shares and price.
const CASH = 1240
const HELD = 2.4
const PRICE = 182.4

const money = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const shareText = (value: number) => `${value.toFixed(4).replace(/\.?0+$/, "")} shares`

function TradeSide({ agent, children }: { readonly agent: ExampleAgent; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={`trade-${agent.id}`} className="grid content-start gap-2.5">
      <SectionHeader
        id={`trade-${agent.id}`}
        level="h3"
        title="Trade with this agent"
        description="Its rules decide before anything is sent."
      />
      <div className="grid gap-3.5 rounded-lg bg-white p-[18px] shadow-e2">{children}</div>
    </section>
  )
}

/** The amount, with its unit as a pill that switches between dollars (USDC) and the stock's shares. */
function AmountInput({ id, label, available, unit, symbol, text, hint, quickAmounts, onMax, onText, onUnit }: {
  readonly id: string
  readonly label: string
  readonly available: string
  readonly unit: "usd" | "shares"
  readonly symbol: string
  readonly text: string
  readonly hint: string | null
  readonly quickAmounts: ReadonlyArray<number>
  readonly onMax: () => void
  readonly onText: (text: string) => void
  readonly onUnit: () => void
}) {
  const invalid = hint !== null
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13.5px] font-semibold">{label}</label>
        <span className="text-caption text-g-500">{available}</span>
      </div>
      <InputGroup
        className={cn(
          "h-auto rounded-[10px] bg-g-50 py-1.5 pr-1.5 pl-2.5 shadow-[inset_0_0_0_1px_rgba(10,11,13,.08)] focus-within:bg-white",
          invalid && "bg-white shadow-[0_0_0_1px_var(--color-loss),0_0_0_4px_rgba(217,58,28,.12)]"
        )}
      >
        <InputGroupInput
          id={id}
          value={text}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-invalid={invalid}
          aria-describedby={hint === null ? undefined : `${id}-hint`}
          onChange={(event) => onText(event.currentTarget.value.replace(/[^\d.]/g, ""))}
          className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums placeholder:text-g-300"
        />
        <Button variant="secondary" size="sm" onClick={onMax}>Max</Button>
        <button
          type="button"
          onClick={onUnit}
          aria-label={`Amount in ${unit === "usd" ? "USDC" : `${symbol} shares`}. Switch to ${
            unit === "usd" ? "shares" : "USDC"
          }`}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] bg-white pr-2 pl-1.5 text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-g-200)] transition-colors duration-fast ease-brand hover:bg-g-50 focus-visible:shadow-[0_0_0_2px_var(--color-blue)] focus-visible:outline-none"
        >
          {unit === "usd" ?
            (
              <>
                <UsdcLogo size={20} />USDC
              </>
            ) :
            <TickerChip symbol={symbol} size="sm" />}
          <Icon name="sort" size={14} className="text-g-400" />
        </button>
      </InputGroup>
      {unit === "usd" && quickAmounts.length > 0 ?
        (
          <fieldset aria-label="Quick amounts" className="flex flex-wrap gap-1.5">
            {quickAmounts.map((amount) => (
              <Button
                key={amount}
                variant="secondary"
                size="xs"
                onClick={() => onText(String(amount))}
              >
                ${amount}
              </Button>
            ))}
          </fieldset>
        ) :
        null}
      {hint === null ?
        null :
        <p id={`${id}-hint`} aria-live="polite" className="min-h-[1.4em] text-caption text-loss">{hint}</p>}
    </div>
  )
}

/** What a quoted trade does, as the receipt will say it. */
function QuoteSummary({ symbol, side, dollars }: {
  readonly symbol: string
  readonly side: "buy" | "sell"
  readonly dollars: number
}) {
  const buying = side === "buy"
  const shares = dollars / PRICE
  return (
    <OrderPreview>
      <OrderPreviewRow label={buying ? "Buy" : "Sell"}>
        <TickerChip symbol={symbol} size="sm" />
        {NAMES[symbol] ?? symbol}
      </OrderPreviewRow>
      <OrderPreviewRow label={buying ? "You pay" : "You sell"}>
        {buying ? money(dollars) : shareText(shares)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Price">{money(PRICE)} a share</OrderPreviewRow>
      <OrderPreviewRow label="You get about">{buying ? shareText(shares) : money(dollars)}</OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        <FairPriceCheck>Within 1%</FairPriceCheck>
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">
        {buying ? shareText(shares * 0.995) : money(dollars * 0.995)}
      </OrderPreviewRow>
    </OrderPreview>
  )
}

/**
 * Asking the agent for one trade: a stock it may trade, buy or sell (when it may do both), how much, the quote and
 * what its rules would do; once asked, the trade followed to its end.
 */
const BOTH_SIDES: ReadonlyArray<"buy" | "sell"> = ["buy", "sell"]

export function TradeBox({ agent, sides = BOTH_SIDES }: {
  readonly agent: ExampleAgent
  readonly sides?: ReadonlyArray<"buy" | "sell">
}) {
  const [side, setSide] = useState<"buy" | "sell">(sides[0] ?? "buy")
  const [symbol, setSymbol] = useState(agent.stocks[0] ?? "NVDA")
  const [unit, setUnit] = useState<"usd" | "shares">(side === "buy" ? "usd" : "shares")
  const [text, setTextNow] = useState("150")
  const [checking, setChecking] = useState(false)
  const [asked, setAsked] = useState<"idle" | "asking" | "sending" | "filled">("idle")

  const typed = Number(text || 0)
  const dollars = unit === "usd" ? typed : typed * PRICE
  const problem = side === "buy" && dollars > CASH ?
    "That's more than your cash." :
    side === "sell" && dollars > HELD * PRICE + 0.001 ?
    "That's more than you have." :
    dollars > 0 && dollars < 1 ?
    "The smallest trade is $1." :
    null
  const ready = dollars > 0 && problem === null
  const name = NAMES[symbol] ?? symbol

  // Its rules are asked again a moment after the amount settles, as the web app's preview is.
  const settling = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const recheck = () => {
    setChecking(true)
    clearTimeout(settling.current)
    settling.current = setTimeout(() => setChecking(false), 500)
  }
  const setText = (next: string) => {
    setTextNow(next)
    recheck()
  }

  const ask = () => {
    setAsked("asking")
    setTimeout(() => setAsked("sending"), 700)
    setTimeout(() => setAsked("filled"), 2600)
  }

  const described = `${side === "buy" ? "Buy" : "Sell"} ${
    side === "buy" ? money(dollars) : shareText(dollars / PRICE)
  } of ${name}`

  if (asked === "sending" || asked === "filled") {
    return (
      <TradeSide agent={agent}>
        <Outcome
          tone={asked === "filled" ? "success" : "pending"}
          title={described.replace(/^Buy/, asked === "filled" ? "Bought" : "Buying").replace(
            /^Sell/,
            asked === "filled" ? "Sold" : "Selling"
          )}
          {...(asked === "filled" ?
            {
              actions: (
                <Button variant="secondary" className="w-full" onClick={() => setAsked("idle")}>Trade again</Button>
              )
            } :
            { description: "Confirming on Base, usually a few seconds." })}
        />
      </TradeSide>
    )
  }

  return (
    <TradeSide agent={agent}>
      {sides.length > 1 ?
        (
          <Tabs
            variant="segmented"
            value={side}
            onValueChange={(value) => {
              setSide(value as "buy" | "sell")
              setUnit(value === "buy" ? "usd" : "shares")
              setText("")
            }}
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
        ) :
        null}

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-[13.5px] font-semibold">Stock</legend>
        <div className="flex flex-wrap gap-1.5">
          {agent.stocks.map((stock) => (
            <button
              key={stock}
              type="button"
              aria-pressed={symbol === stock}
              onClick={() => {
                setSymbol(stock)
                recheck()
              }}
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

      <AmountInput
        id={`trade-amount-${agent.id}`}
        label={`${side === "buy" ? "Buy" : "Sell"} ${name}`}
        available={side === "buy" ? `${money(CASH)} cash available` : shareText(HELD)}
        unit={unit}
        symbol={symbol}
        text={text}
        hint={problem}
        quickAmounts={side === "buy" ? [50, 100, 150] : []}
        onText={setText}
        onUnit={() => {
          const next = unit === "usd" ? "shares" : "usd"
          setText(typed === 0 ? "" : next === "usd" ? (typed * PRICE).toFixed(2) : (typed / PRICE).toFixed(4))
          setUnit(next)
        }}
        onMax={() =>
          setText(
            side === "buy" ?
              (unit === "usd" ? CASH.toFixed(2) : (CASH / PRICE).toFixed(4)) :
              (unit === "usd" ? (HELD * PRICE).toFixed(2) : String(HELD))
          )}
      />

      {ready ? <QuoteSummary symbol={symbol} side={side} dollars={dollars} /> : null}

      {ready ?
        (
          <div aria-live="polite">
            {checking ?
              (
                <p className="flex items-center gap-2 text-label-sm text-g-500">
                  <Spinner size={14} />Checking its rules…
                </p>
              ) :
              dollars > 100 ?
              <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided> :
              <Decided icon="check-circle" tone="gain">Within its rules, so it sends it itself.</Decided>}
          </div>
        ) :
        null}

      <Button size="lg" disabled={!ready} loading={asked === "asking"} onClick={ask}>
        Ask {agent.name} to {side}
      </Button>
    </TradeSide>
  )
}

/** Before your cash and shares are read the box waits; if they can't be, it says so with a retry. */
export function TradeBoxWaiting({ agent, failed }: { readonly agent: ExampleAgent; readonly failed: boolean }) {
  return (
    <TradeSide agent={agent}>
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
    <TradeSide agent={agent}>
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
    <TradeSide agent={agent}>
      <p className="text-[13.5px] text-g-700">
        {agent.name}{" "}
        is done for today, so it can't take a trade now. Used today's $250 budget. Starts again at 01:00, midnight UTC.
      </p>
    </TradeSide>
  )
}
