import type { Agent } from "@bluechip/domain/agents/Agent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Shares, Usdc } from "@bluechip/domain/market/Units"
import { configOf } from "@bluechip/domain/policies/Policy"
import { trade } from "@bluechip/domain/policies/Trade"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { stocksAtom } from "../../../../atoms/market.ts"
import { fetchedPortfolioAtom, portfolioAtom } from "../../../../atoms/portfolio.ts"
import { AmountInput } from "../../../../components/fields/AmountInput.tsx"
import { LimitSlot } from "../../../../components/LimitSlot.tsx"
import { useQuote } from "../../../../hooks/useQuote.ts"
import { shareCount, usdcDollars } from "../../../../lib/amounts.ts"
import {
  amountOf,
  amountProblem,
  amountProblemText,
  maxText,
  textInUnit,
  type TradeFunds,
  type TradeSide,
  type TradeUnit
} from "../../../../lib/tradeAmount.ts"
import { useAskAgent } from "../../hooks/useAskAgent.ts"
import { useIntentPreview } from "../../hooks/useIntentPreview.ts"
import { AgentTradeProgress } from "./AgentTradeProgress.tsx"
import { AgentTradeCheck } from "./trade/AgentTradeCheck.tsx"
import { StockChoice } from "./trade/StockChoice.tsx"

/** The ways its trade rule lets it go: buy, sell or both (a rebalancer does both). */
const sidesOf = (agent: Agent): ReadonlyArray<TradeSide> => {
  const direction = configOf(agent.spec.policies, trade)?.direction ?? "both"
  return direction === "buy" ? ["buy"] : direction === "sell" ? ["sell"] : ["buy", "sell"]
}

/**
 * Asking the agent for one trade, step by step: a stock it may trade, buy or sell, and how much (dollars to spend,
 * shares to sell); while you type, its rules say what would happen (it sends it, it needs your Face ID, a rule blocks
 * it, or it waits). An amount over your cash or shares, or under the smallest trade, isn't asked for; until your cash
 * and shares are read it waits, with a retry if they can't be. Then the card follows the trade live.
 */
export function TradeWithAgent(
  { agent, nameOf }: Readonly<{ agent: Agent; nameOf: (symbol: StockSymbol) => string }>
) {
  const stocks = configOf(agent.spec.policies, trade)?.stocks ?? []
  const sides = sidesOf(agent)
  const [symbol, setSymbol] = useState<StockSymbol | null>(stocks[0] ?? null)
  const [side, setSide] = useState<TradeSide>(sides[0] ?? "buy")
  const [text, setText] = useState("")
  const [unit, setUnit] = useState<TradeUnit>(side === "buy" ? "usd" : "shares")
  const { ask, asking, reset } = useAskAgent(agent.id)

  const allStocks = useAtomValue(stocksAtom)
  const portfolio = useAtomValue(portfolioAtom)
  const refreshPortfolio = useAtomRefresh(fetchedPortfolioAtom)
  const owned = Option.getOrNull(AsyncResult.value(portfolio))
  const stock = AsyncResult.isSuccess(allStocks) ? allStocks.value.find((each) => each.symbol === symbol) : undefined
  const funds: TradeFunds = {
    side,
    cash: owned?.cash ?? BigInt(0),
    held: owned !== null && symbol !== null ?
      owned.holdings.find((holding) => holding.symbol === symbol)?.shares ?? BigInt(0) :
      BigInt(0),
    price: stock?.price?.price ?? stock?.reference?.price ?? null
  }
  const typed = amountOf(text, unit, funds)
  const problem = owned === null ? null : amountProblem(typed, funds)
  // Asked for, and previewed, only once it can be: against cash and shares that were read, and not over them.
  const amount = owned === null || problem !== null ? null : typed
  const preview = useIntentPreview(agent.id, symbol, side, amount)
  const quote = useQuote(symbol ?? ("" as StockSymbol), side, symbol === null ? null : amount as Usdc | Shares | null)

  if (stocks.length === 0) return null

  return (
    <section aria-labelledby={`trade-${agent.id}`} className="grid content-start gap-2.5">
      <SectionHeader
        id={`trade-${agent.id}`}
        level="h3"
        title="Trade with this agent"
        description="Its rules decide before anything is sent."
      />
      <div className="grid gap-3.5 rounded-lg bg-white p-[18px] shadow-e2">
        {asking.status !== "asked" && owned === null ?
          AsyncResult.isFailure(portfolio) ?
            <LoadProblem what="your cash and shares" onRetry={refreshPortfolio} size="sm" /> :
            (
              <div aria-busy className="grid gap-3.5">
                <SkeletonBlock className="h-[26px] w-[110px]" />
                <SkeletonBlock className="h-[88px] w-full" />
                <SkeletonBlock className="h-11 w-full" />
              </div>
            ) :
          asking.status === "asked" ?
          (
            <AgentTradeProgress
              intent={asking.intent}
              nameOf={nameOf}
              onDone={() => {
                reset()
                setText("")
              }}
            />
          ) :
          (
            <>
              {sides.length > 1 ?
                (
                  <Tabs
                    variant="segmented"
                    value={side}
                    onValueChange={(value) => {
                      setSide(value as TradeSide)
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

              <StockChoice stocks={stocks} symbol={symbol} nameOf={nameOf} onPick={setSymbol} />

              <AmountInput
                label={`${side === "buy" ? "Buy" : "Sell"} ${symbol === null ? "" : nameOf(symbol)}`}
                available={side === "buy" ?
                  `${formatMoney(usdcDollars(funds.cash))} cash available` :
                  formatShareCount(shareCount(funds.held))}
                unit={unit}
                symbol={symbol ?? ""}
                text={text}
                hint={problem === null ? null : amountProblemText(problem, side)}
                invalid={problem !== null}
                quickAmounts={side === "buy" ? [50, 100, 150] : []}
                onTextChange={setText}
                onUnitChange={(next) => {
                  setText(textInUnit(text, unit, next, funds))
                  setUnit(next)
                }}
                onMax={(side === "buy" ? funds.cash : funds.held) === BigInt(0) || funds.price === null ?
                  undefined :
                  () => setText(maxText(unit, funds))}
              />

              <AgentTradeCheck stock={stock} side={side} quote={quote} preview={preview} />

              <LimitSlot limits={["intents.agentPerDay", "gas.sponsoredUsdPerMonth", "gas.modes"]} />
              {asking.status === "failed" && !asking.limited ?
                (
                  <Alert variant="destructive">
                    <AlertDescription>{asking.message}</AlertDescription>
                  </Alert>
                ) :
                null}

              <Button
                size="lg"
                disabled={symbol === null || amount === null}
                loading={asking.status === "asking"}
                onClick={() => {
                  if (symbol !== null && amount !== null) void ask(symbol, side, amount)
                }}
              >
                Ask {agent.name} to {side === "buy" ? "buy" : "sell"}
              </Button>
            </>
          )}
      </div>
    </section>
  )
}
