// The portfolio's results: your money with its profit in all and what trades cost (`SummaryCard.tsx`), and the chart
// of its value or profit over time (`HistoryChart.tsx`), as `features/portfolio/` lays them out.
import { PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { MoneyCard } from "@bluechip/ui/bluechip/portfolio-summary"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { cn } from "@bluechip/ui/lib/cn"
import { formatChange, formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { DAY_CHANGE, profitRanges, TOTAL, valueRanges } from "../money/examples.ts"
import { PERFORMANCE, PROFIT } from "./examples.ts"

/** Results: loaded, still loading beside a known value, or none yet (no trades). */
type ResultsState = "loaded" | "loading" | "noTrades"

function ProfitInAll() {
  return (
    <div className="grid gap-1 sm:justify-items-end sm:text-right">
      <span className="text-label text-g-500">Profit in all</span>
      <b
        className={cn(
          "text-[22px] leading-none font-semibold tracking-[-0.03em] tabular-nums",
          PROFIT < 0 ? "text-loss" : "text-gain"
        )}
      >
        {formatChange(PROFIT)}
      </b>
      <span className="flex flex-wrap items-center gap-1.5 text-label text-g-500">
        <PriceChange value={(PROFIT / PERFORMANCE.cost) * 100} />
        on {formatMoney(PERFORMANCE.cost)} you paid
      </span>
    </div>
  )
}

function Breakdown({ noTrades }: { readonly noTrades: boolean }) {
  const figures = [
    { label: "Realised", value: formatChange(noTrades ? 0 : PERFORMANCE.realised) },
    { label: "Unrealised", value: formatChange(noTrades ? 0 : PERFORMANCE.unrealised) },
    { label: "Costs", value: formatMoney(noTrades ? 0 : PERFORMANCE.fees + PERFORMANCE.slippage) }
  ]

  return (
    <div className="grid gap-2.5 border-t border-g-100 pt-3.5">
      <dl className="grid grid-cols-3 gap-3">
        {figures.map((figure) => (
          <div key={figure.label} className="grid gap-0.5">
            <dt className="text-label-sm text-g-500">{figure.label}</dt>
            <dd className="text-body-sm font-semibold text-g-800 tabular-nums">{figure.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-label-sm text-g-500">
        {noTrades ?
          "No trades yet." :
          `${PERFORMANCE.trades} trades: ${formatMoney(PERFORMANCE.fees)} in pool fees and ${
            formatMoney(PERFORMANCE.slippage)
          } of slippage, plus ${PERFORMANCE.gas} of gas.`}
      </p>
    </div>
  )
}

/** Your money on the portfolio: value and today's move, the profit in all at its right, the breakdown under it. */
export function SummaryCard({ state = "loaded", moved = 0 }: {
  readonly state?: ResultsState
  /** Dollars a new price moved it by. */
  readonly moved?: number
}) {
  const value = TOTAL + moved
  const dayChange = DAY_CHANGE + moved
  return (
    <MoneyCard
      value={value}
      dayChange={dayChange}
      dayChangePercent={(dayChange / (value - dayChange)) * 100}
      aside={state === "loading" ?
        (
          <div aria-busy className="grid gap-2">
            <SkeletonBlock className="h-3.5 w-20" />
            <SkeletonBlock className="h-6 w-32" />
          </div>
        ) :
        state === "noTrades" ?
        (
          <div className="grid gap-1 sm:justify-items-end sm:text-right">
            <span className="text-label text-g-500">Profit in all</span>
            <b className="text-[22px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{formatChange(0)}</b>
            <span className="text-label text-g-500">Nothing held yet</span>
          </div>
        ) :
        <ProfitInAll />}
    >
      {state === "loading" ? null : <Breakdown noTrades={state === "noTrades"} />}
    </MoneyCard>
  )
}

/** The chart: building (fewer than two snapshots), loading, or drawn. */
type ChartState = "drawn" | "loading" | "building"

/** Your portfolio over time, as its value or its profit and loss, one toggle apart. */
export function HistoryChart({ state = "drawn" }: { readonly state?: ChartState }) {
  const [measure, setMeasure] = useState<"value" | "profit">("value")

  return (
    <section aria-label="Portfolio over time" className="grid rounded-lg bg-white pt-4 shadow-e2">
      <Tabs
        variant="segmented"
        value={measure}
        onValueChange={(value) => setMeasure(value === "profit" ? "profit" : "value")}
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

      {state === "building" && measure === "value" ?
        (
          <p className="px-5 pt-4 pb-5 text-body-sm text-g-600">
            Your chart starts building today. We record your portfolio's value every 4 hours and keep the last 30 days.
          </p>
        ) :
        (
          <PortfolioChart
            key={measure}
            title={measure === "value" ? "Portfolio value" : "Profit and loss"}
            measure={measure}
            loading={state === "loading"}
            ranges={measure === "value" ? valueRanges(TOTAL) : profitRanges(PROFIT)}
            height={170}
            className="rounded-none bg-transparent pt-3 shadow-none"
          />
        )}
    </section>
  )
}
