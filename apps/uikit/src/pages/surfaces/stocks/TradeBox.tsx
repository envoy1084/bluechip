// The box to buy or sell one stock on its page (`features/stocks/components/QuoteBox.tsx`): amount in dollars or
// shares, the quote, the price checks, then Face ID and where the trade stands. Each scenario starts it in one state;
// typing gets a new quote, and Buy or Sell goes through Face ID to the fill.
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { useEffect, useState } from "react"
import { type ExampleStock, gapOf } from "../money/examples.ts"
import { AmountField, type AmountUnit } from "./AmountField.tsx"
import { CASH_AVAILABLE, HELD_SHARES, QUOTE } from "./examples.ts"
import { QuoteSummary, QuoteSummarySkeleton, TradeProgress } from "./TradeFacts.tsx"

/** Where the box starts. */
export type TradeScenario =
  | "empty"
  | "quoted"
  | "overCash"
  | "noCash"
  | "quoteFailed"
  | "apart"
  | "paused"
  | "notTradable"

const STARTING_TEXT: Partial<Record<TradeScenario, string>> = {
  quoted: "150",
  overCash: "2000",
  quoteFailed: "150",
  apart: "150",
  paused: "150"
}

/** How long a quote, Face ID and Base each take in the example. */
const QUOTE_MS = 700
const FACE_ID_MS = 1300
const BASE_MS = 1600

const CARD = "grid content-start gap-3.5 rounded-lg bg-white px-5 py-[18px] shadow-e2"

export function TradeBox(
  { stock, scenario = "empty" }: { readonly stock: ExampleStock; readonly scenario?: TradeScenario }
) {
  const [side, setSide] = useState<"buy" | "sell">("buy")
  const [unit, setUnit] = useState<AmountUnit>("usd")
  const [text, setText] = useState(STARTING_TEXT[scenario] ?? "")
  const [answered, setAnswered] = useState("")
  const [phase, setPhase] = useState<"form" | "signing" | "sending" | "filled">("form")

  // A new amount gets a new quote; Face ID, then Base, move a sent trade on.
  const asked = `${side} ${unit} ${text}`
  const quoting = text !== "" && answered !== asked
  useEffect(() => {
    if (answered === asked) return
    const timer = setTimeout(() => setAnswered(asked), QUOTE_MS)
    return () => clearTimeout(timer)
  }, [asked, answered])
  useEffect(() => {
    if (phase !== "signing" && phase !== "sending") return
    const timer = setTimeout(
      () => setPhase(phase === "signing" ? "sending" : "filled"),
      phase === "signing" ? FACE_ID_MS : BASE_MS
    )
    return () => clearTimeout(timer)
  }, [phase])

  const cash = scenario === "noCash" ? 0 : CASH_AVAILABLE
  const typed = text === "" ? null : Number(text)
  const dollars = typed === null ? null : unit === "usd" ? typed : typed * stock.price

  if (phase === "sending" || phase === "filled") {
    return (
      <section aria-label="Trade status" className={CARD}>
        <TradeProgress
          stock={stock}
          end={phase === "filled" ? "filled" : "sending"}
          side={side}
          dollars={dollars ?? QUOTE.usdc}
          onNext={() => {
            setPhase("form")
            setText("")
          }}
        />
      </section>
    )
  }

  const over = dollars !== null && dollars > (side === "buy" ? cash : HELD_SHARES * stock.price)
  const belowMinimum = side === "buy" && dollars !== null && dollars > 0 && dollars < 1
  const quote = dollars === null || dollars === 0 || over || belowMinimum ?
    "none" :
    quoting ?
    "loading" :
    scenario === "quoteFailed" ?
    "failed" :
    "ready"

  const available = side === "buy" ?
    `${formatMoney(cash)} cash available` :
    `${formatShareCount(HELD_SHARES)}, worth ${formatMoney(HELD_SHARES * stock.price)}`
  const hint = over ?
    side === "buy" ? "That's more than your cash." : "That's more than you have." :
    belowMinimum ?
    "The smallest trade is $1." :
    quote === "loading" ?
    "Getting a price…" :
    quote === "ready" && dollars !== null ?
    side === "buy" ?
      `About ${formatShareCount(dollars / stock.price)} for ${formatMoney(dollars)}.` :
      `About ${formatMoney(dollars)} for ${formatShareCount(dollars / stock.price)}.` :
    quote === "failed" ?
    null :
    side === "buy" ?
    "Enter an amount. The smallest trade is $1." :
    "Enter how much to sell."

  const max = () => {
    if (side === "buy") setText(unit === "usd" ? cash.toFixed(2) : (cash / stock.price).toFixed(5))
    else setText(unit === "shares" ? String(HELD_SHARES) : (HELD_SHARES * stock.price).toFixed(2))
  }
  const signing = phase === "signing"
  const tradable = scenario !== "notTradable"
  const gap = gapOf(stock)
  const paused = scenario === "paused" && quote === "ready"

  return (
    <section aria-label={`Trade ${stock.name}`} className={CARD}>
      <Tabs
        variant="segmented"
        value={side}
        onValueChange={(value) => {
          setSide(value === "sell" ? "sell" : "buy")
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

      {tradable ?
        (
          <AmountField
            label={side === "buy" ? `Buy ${stock.name}` : `Sell ${stock.name}`}
            available={available}
            unit={unit}
            symbol={stock.symbol}
            text={text}
            hint={hint}
            invalid={over || belowMinimum}
            quickAmounts={side === "buy" && cash > 0 ? [50, 100, 150] : []}
            onMax={side === "buy" && cash === 0 ? undefined : max}
            onTextChange={setText}
            onUnitChange={(next) => {
              if (typed !== null) {
                setText(
                  next === "shares" ? (typed / stock.price).toFixed(5) : (typed * stock.price).toFixed(2)
                )
              }
              setUnit(next)
            }}
          />
        ) :
        (
          <Alert variant="info">
            <AlertDescription>{stock.name} can't be traded right now.</AlertDescription>
          </Alert>
        )}

      {side === "buy" && tradable && (cash === 0 || over) ?
        (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2.5 surface-well">
            <span className="text-label text-g-700">
              {cash === 0 ? `Add cash to buy ${stock.name}.` : "Add cash, or lower the amount."}
            </span>
            <Button variant="secondary" size="sm">
              <Icon name="plus" size={14} />Add cash
            </Button>
          </div>
        ) :
        null}

      {quote === "loading" && <QuoteSummarySkeleton stock={stock} route />}
      {quote === "ready" && dollars !== null && (
        <div className="grid gap-2">
          <QuoteSummary
            stock={stock}
            side={side}
            dollars={dollars}
            fair={scenario === "paused" ? "withinPaused" : "within"}
            route
          />
          <p className="flex items-start gap-1.5 px-1 text-label-sm text-g-500">
            <Icon name="info" size={14} className="mt-[3px] shrink-0 text-g-400" />
            It brought the most after gas.
          </p>
        </div>
      )}
      {quote === "failed" && (
        <Alert variant="destructive">
          <AlertDescription>We couldn't get a quote. Check your connection and try again.</AlertDescription>
        </Alert>
      )}

      {paused || Math.abs(gap) > 1 ?
        (
          <Alert variant="warning">
            <AlertTitle>{paused ? "Prices are paused" : "Prices disagree"}</AlertTitle>
            <AlertDescription>
              {paused ?
                "It's the weekend or a holiday: Chainlink shows the last price before the pause, and the pool may have moved since. Trades must stay within 0.5% of it." :
                `The stock market and Chainlink are ${
                  Math.abs(gap).toFixed(1)
                }% apart. The trade is checked against Chainlink's price.`}
            </AlertDescription>
          </Alert>
        ) :
        null}

      <Button
        size="lg"
        disabled={!tradable || quote !== "ready" || signing}
        aria-busy={signing || undefined}
        className="gap-2.5 disabled:opacity-100"
        onClick={() => setPhase("signing")}
      >
        {signing ?
          (
            <span className="relative grid place-items-center">
              <i
                aria-hidden
                className="absolute size-5 animate-ping rounded-full bg-white/15 [animation-duration:1.8s] motion-reduce:hidden"
              />
              <Icon name="face-id" size={18} />
            </span>
          ) :
          <Icon name="face-id" size={18} />}
        <TextMorph>{signing ? "Waiting for Face ID…" : `${side === "buy" ? "Buy" : "Sell"} with Face ID`}</TextMorph>
      </Button>
    </section>
  )
}
