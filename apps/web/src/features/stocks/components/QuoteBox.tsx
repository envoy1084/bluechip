import type { Stock } from "@bluechip/domain/market/Market"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import type { Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { useForm, useStore } from "@tanstack/react-form"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect } from "react"
import { fetchedPortfolioAtom, portfolioAtom } from "../../../atoms/portfolio.ts"
import { useQuote } from "../../../hooks/useQuote.ts"
import { track } from "../../../lib/analytics.ts"
import {
  amountOf,
  type AmountProblem,
  maxText,
  textInUnit,
  tradeAmountSchema,
  type TradeFunds,
  type TradeSide,
  type TradeUnit
} from "../../../lib/tradeAmount.ts"
import { useTrade } from "../hooks/useTrade.ts"
import { amountHint } from "../model/amountHint.ts"
import { PriceCheck } from "./trade/PriceCheck.tsx"
import { TradeAmount } from "./trade/TradeAmount.tsx"
import { TradeButton } from "./trade/TradeButton.tsx"
import { TradeChecks } from "./trade/TradeChecks.tsx"
import { TradeQuote } from "./trade/TradeQuote.tsx"
import { TradeProgress } from "./TradeProgress.tsx"

const BOX = "grid content-start gap-3.5 rounded-lg bg-white px-5 py-[18px] shadow-e2"

/**
 * Buy with cash or sell shares of one stock, typed in dollars or shares: the amount, the quote with the route it would
 * go with and its gas, the checks, then Face ID and where it stands. Buys always spend an exact USDC amount and sells
 * sell exact shares; the other unit converts at the current price. Until your cash and shares are read it waits, and
 * if they can't be, it says so with a retry: an amount is never checked against cash it doesn't know.
 */
export function QuoteBox({ stock }: Readonly<{ stock: Stock }>) {
  const portfolio = useAtomValue(portfolioAtom)
  const refresh = useAtomRefresh(fetchedPortfolioAtom)
  // The last portfolio read stays while it's read again, so a trade on its way keeps its box.
  const owned = AsyncResult.value(portfolio)

  if (Option.isSome(owned)) return <TradeBox stock={stock} owned={owned.value} />
  if (AsyncResult.isFailure(portfolio)) {
    return (
      <section className={BOX} aria-label={`Trade ${stock.name}`}>
        <LoadProblem what="your cash and shares" onRetry={refresh} size="sm" />
      </section>
    )
  }
  return (
    <section className={BOX} aria-label={`Trade ${stock.name}`} aria-busy>
      <SkeletonBlock className="h-[26px] w-[110px]" />
      <SkeletonBlock className="h-[88px] w-full" />
      <SkeletonBlock className="h-11 w-full" />
    </section>
  )
}

function TradeBox({ stock, owned }: Readonly<{ stock: Stock; owned: Portfolio }>) {
  const { flow, reset, start } = useTrade(stock.symbol)

  const form = useForm({
    defaultValues: { side: "buy" as TradeSide, unit: "usd" as TradeUnit, text: "" },
    onSubmit: ({ value }) => {
      const amount = amountOf(value.text, value.unit, { side: value.side, price, held: funds.held })
      if (amount === null) return
      track({ _tag: "trade_review_opened", symbol: stock.symbol, side: value.side, entry: "stock_page" })
      return start(value.side, value.side === "buy" ? { usdc: Usdc.make(amount) } : { shares: Shares.make(amount) })
    }
  })
  const { side, text, unit } = useStore(form.store, (state) => state.values)
  const errors = useStore(form.store, (state) => state.fieldMeta.text?.errors ?? [])

  const price = stock.price?.price ?? stock.reference?.price ?? null
  const funds: TradeFunds = {
    side,
    cash: owned.cash,
    held: owned.holdings.find((holding) => holding.symbol === stock.symbol)?.shares ?? BigInt(0),
    price
  }

  // The amount was checked against the cash and shares known when it was typed; check it again once they load or
  // move, so an amount typed before your cash arrived isn't left marked as more than you have. The funds are what
  // set it off, not what it reads: the field's validator already has them.
  useEffect(() => {
    if (form.getFieldValue("text") !== "") void form.validateField("text", "change")
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [form, funds.cash, funds.held, price])

  const amount = amountOf(text, unit, funds)
  const problem = errors.flatMap((error) => error === undefined ? [] : [(error as { message: AmountProblem }).message])
    .at(0)
  const asked = stock.tradable && problem === undefined ? amount : null
  const quote = useQuote(stock.symbol, side, asked as Usdc | Shares | null)

  const step = flow.status === "sent" || flow.status === "failed" ? "idle" : flow.status
  const hint = amountHint(
    problem === "overAvailable" ?
      { _tag: "OverAvailable", side } :
      problem === "belowMinimum" ?
      { _tag: "BelowMinimum" } :
      quote.status === "loading" ?
      { _tag: "Quoting" } :
      quote.status === "ready" ?
      { _tag: "Quoted" } :
      quote.status === "failed" ?
      { _tag: "QuoteFailed" } :
      { _tag: "Empty", side, symbol: stock.symbol, held: funds.held }
  )

  if (flow.status === "sent") {
    return (
      <section className={BOX} aria-label="Trade status">
        <TradeProgress
          trade={flow.trade}
          name={stock.name}
          onDone={() => {
            reset()
            form.setFieldValue("text", "")
          }}
        />
      </section>
    )
  }

  return (
    <form
      className={BOX}
      aria-label={`Trade ${stock.name}`}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <Tabs
        variant="segmented"
        value={side}
        onValueChange={(value) => {
          form.setFieldValue("side", value as TradeSide)
          form.setFieldValue("text", "")
          reset()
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

      <form.Field
        name="text"
        validators={{ onChange: tradeAmountSchema(unit, funds), onChangeListenTo: ["side", "unit"] }}
      >
        {(field) => (
          <TradeAmount
            stock={stock}
            funds={funds}
            unit={unit}
            text={field.state.value}
            hint={hint}
            invalid={problem !== undefined}
            over={problem === "overAvailable"}
            onText={field.handleChange}
            onUnit={(next) => {
              field.handleChange(textInUnit(field.state.value, unit, next, funds))
              form.setFieldValue("unit", next)
            }}
            onMax={() => field.handleChange(maxText(unit, funds))}
          />
        )}
      </form.Field>

      <TradeQuote stock={stock} side={side} quote={quote} />
      <PriceCheck stock={stock} />

      <TradeChecks
        stock={stock}
        quoted={quote.status === "ready"}
        failure={flow.status === "failed" ? flow.message : null}
      />

      <TradeButton
        side={side}
        step={step}
        disabled={!stock.tradable || quote.status !== "ready" || problem !== undefined}
      />
    </form>
  )
}
