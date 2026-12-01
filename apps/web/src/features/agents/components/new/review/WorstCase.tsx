import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { formatDollars, listNames } from "@bluechip/domain/policies/Format"
import { configOf } from "@bluechip/domain/policies/Policy"
import { slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { isNoTradeLimit, tradesPerDay } from "@bluechip/domain/policies/TradesPerDay"
import { WorstCaseCard } from "@bluechip/ui/bluechip/worst-case-card"

/**
 * The most it could do on its worst day, from its rules, its money cap first: what it could spend, how much at once,
 * how many trades only when that's a limit of its own, and what it could lose to prices in a week.
 */
export function WorstCase({ spec, nameOf }: Readonly<{ spec: AgentSpec; nameOf: (symbol: StockSymbol) => string }>) {
  const perDay = configOf(spec.policies, tradesPerDay)
  const maxPerTrade = configOf(spec.policies, tradeSize)?.maxPerTrade ?? BigInt(0)
  const budget = configOf(spec.policies, trade)?.dailyBudget ?? BigInt(0)
  const stocks = configOf(spec.policies, trade)?.stocks ?? []
  const loss = configOf(spec.policies, slippageBudget)?.budgetUsdc
  const lossLine = loss === undefined ? null : (
    <>
      {" "}In a week it can lose at most <b>{formatDollars(loss)}</b> to prices.
    </>
  )
  const count = perDay === undefined || isNoTradeLimit(perDay) ?
    null :
    (
      <>
        , in at most <b>{perDay.count === 1 ? "one trade" : `${perDay.count} trades`}</b>
      </>
    )

  return (
    <WorstCaseCard>
      {budget > BigInt(0) ?
        (
          <>
            On its worst day, this agent could spend at most <b>{formatDollars(budget)}</b> on buys, up to{" "}
            <b>{formatDollars(maxPerTrade)}</b> at once{count}, only in {listNames(stocks.map(nameOf))}.{lossLine}{" "}
            It can never move money out of your account.
          </>
        ) :
        (
          <>
            On its worst day, this agent could sell up to <b>{formatDollars(maxPerTrade)}</b> at once{count}, only in
            {" "}
            {listNames(stocks.map(nameOf))}.{lossLine} It never buys, and it can never move money out of your account.
          </>
        )}
    </WorstCaseCard>
  )
}
