import type { PortfolioPerformance } from "@bluechip/domain/performance/Performance"
import type { Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ChartPlaceholder, PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { portfolioHistoryAtom } from "../../../atoms/portfolio.ts"
import { moneySummary } from "../../../lib/moneySummary.ts"
import { costsSentence } from "../../../lib/performance.ts"
import { performanceAtom } from "../atoms/performance.ts"
import { profitRanges, valueRanges } from "../model/chartRanges.ts"

type Measure = "value" | "profit"

/**
 * Your money in one card: what it's worth, with today's move first and the past week and month a tap away, or your
 * profit and loss since your first trade. A measure that didn't load says so, with Try again.
 */
export function YourMoney(
  { portfolio, performance }: Readonly<{
    portfolio: Portfolio
    performance: AsyncResult.AsyncResult<PortfolioPerformance, unknown>
  }>
) {
  const history = useAtomValue(portfolioHistoryAtom)
  const refreshHistory = useAtomRefresh(portfolioHistoryAtom)
  const refreshPerformance = useAtomRefresh(performanceAtom)
  const [measure, setMeasure] = useState<Measure>("value")

  const { value, dayChange, dayChangePercent } = moneySummary(portfolio, (symbol) => symbol)
  const points = AsyncResult.isSuccess(history) ? history.value : []
  const series = AsyncResult.isSuccess(performance) ? performance.value.series : []
  const ranges = measure === "value" ?
    valueRanges(points, { amount: dayChange, percent: dayChangePercent }) :
    profitRanges(series)
  const loaded = measure === "value" ? AsyncResult.isSuccess(history) : AsyncResult.isSuccess(performance)
  const waitingForValue = measure === "value" && AsyncResult.isSuccess(history) && points.length < 2
  const failed = measure === "value" ? AsyncResult.isFailure(history) : AsyncResult.isFailure(performance)

  return (
    <section aria-label="Your money" className="grid rounded-lg bg-white pt-4 shadow-e2">
      <Tabs
        variant="segmented"
        value={measure}
        onValueChange={(value) => setMeasure(value as Measure)}
        className="px-5"
      >
        <TabsList
          aria-label="Chart"
          className="w-fit [&_[role=tab]]:h-[26px] [&_[role=tab]]:px-3 [&_[role=tab]]:text-label-sm"
        >
          <TabsTab value="value">Value</TabsTab>
          <TabsTab value="profit">Profit</TabsTab>
        </TabsList>
      </Tabs>

      {waitingForValue ?
        (
          // No line to draw yet, but what it's worth and today's move are known: they lead, as the chart's would.
          <div className="grid gap-1 px-5 pt-4 pb-3">
            <span className="text-label text-g-600">Your money</span>
            <b className="text-[32px] leading-[1.1] font-semibold tracking-[-0.035em] tabular-nums">
              {formatMoney(value)}
            </b>
            <span className="flex items-center gap-1.5 text-label text-g-600">
              <PriceChange value={dayChangePercent} amount={dayChange} />
              Today
            </span>
            <ChartPlaceholder
              title="Your chart starts building today"
              line="We record your portfolio's value every 4 hours and keep the last 30 days."
              height={170}
              className="mt-3.5"
            />
          </div>
        ) :
        failed ?
        (
          <LoadProblem
            what={measure === "value" ? "your portfolio's history" : "your results"}
            onRetry={measure === "value" ? refreshHistory : refreshPerformance}
            size="sm"
            className="px-5 pt-4 pb-5"
          />
        ) :
        (
          <PortfolioChart
            // A new chart per measure, and once its data arrives, so its range (today's first) and focus start over.
            key={`${measure}:${loaded}`}
            title={measure === "value" ? "Your money" : "Profit and loss"}
            measure={measure}
            loading={measure === "value" ? AsyncResult.isInitial(history) : AsyncResult.isInitial(performance)}
            ranges={ranges}
            defaultRange={ranges.some((range) => range.id === "1D") ? "1D" : ranges.at(-1)?.id ?? ""}
            height={170}
            holdRangeRoom
            className="rounded-none bg-transparent pt-3 shadow-none"
          />
        )}

      {AsyncResult.isSuccess(performance) && performance.value.trades > 0 && (
        <p className="border-t border-g-100 px-5 py-3.5 text-label-sm text-g-600">
          Your trades cost {costsSentence(performance.value.costs)}.
        </p>
      )}

      {AsyncResult.isSuccess(performance) && performance.value.flagged > 0 && (
        <p className="border-t border-g-100 px-5 py-3.5 text-label-sm text-g-500">
          {performance.value.flagged === 1 ? "One balance change" : `${performance.value.flagged} balance changes`}{" "}
          came from outside bluechip. They count at the market price when we found them.
        </p>
      )}
    </section>
  )
}
