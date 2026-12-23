// Your money on the portfolio, as `features/portfolio/components/YourMoney.tsx` lays it out: what it's worth with
// today's move first, its value or profit over time, then what your trades cost and any balance change from outside.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ChartPlaceholder, PortfolioChart, type PortfolioRange } from "@bluechip/ui/bluechip/portfolio-chart"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { toast } from "@bluechip/ui/components/toast"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { DAY_CHANGE, profitRanges, TOTAL, valueRanges } from "../money/examples.ts"
import { COSTS_SENTENCE, PROFIT } from "./examples.ts"

/** The card: drawn, its chart still loading, its chart starting today, or its history not loaded. */
export type YourMoneyState = "drawn" | "chartLoading" | "building" | "chartFailed"

// Today, then the week and the month: today is the month's last day of 4-hourly points, with today's move.
const valueWithToday = (value: number, dayChange: number): ReadonlyArray<PortfolioRange> => {
  const ranges = valueRanges(value)
  const month = ranges.at(-1)!
  const today: PortfolioRange = {
    id: "1D",
    description: "Today",
    // Ticked by hour, as the app's today is: the last of the seven 4-hourly points is 20:00.
    points: month.points.slice(-7).map((point, index) => ({
      ...point,
      tick: `${String((20 + index * 4) % 24).padStart(2, "0")}:00`
    })),
    change: { amount: dayChange, percent: (dayChange / (value - dayChange)) * 100 }
  }
  return [today, ...ranges]
}

/**
 * Your money in one card; `moved` is dollars a new price moved it by, so its value rolls. `flagged` counts the balance
 * changes that came from outside bluechip.
 */
export function YourMoneyCard({ state = "drawn", moved = 0, flagged = 0 }: {
  readonly state?: YourMoneyState
  readonly moved?: number
  readonly flagged?: number
}) {
  const [measure, setMeasure] = useState<"value" | "profit">("value")
  const ranges = measure === "value" ? valueWithToday(TOTAL + moved, DAY_CHANGE + moved) : profitRanges(PROFIT)

  return (
    <section aria-label="Your money" className="grid rounded-lg bg-white pt-4 shadow-e2">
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
          <div className="grid gap-1 px-5 pt-4 pb-3">
            <span className="text-label text-g-600">Your money</span>
            <b className="text-[32px] leading-[1.1] font-semibold tracking-[-0.035em] tabular-nums">
              {formatMoney(TOTAL)}
            </b>
            <span className="flex items-center gap-1.5 text-label text-g-600">
              <PriceChange value={0} amount={0} />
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
        state === "chartFailed" ?
        (
          <LoadProblem
            what={measure === "value" ? "your portfolio's history" : "your results"}
            onRetry={() => toast("Trying again")}
            size="sm"
            className="px-5 pt-4 pb-5"
          />
        ) :
        (
          <PortfolioChart
            key={measure}
            title={measure === "value" ? "Your money" : "Profit and loss"}
            measure={measure}
            loading={state === "chartLoading"}
            ranges={ranges}
            defaultRange={measure === "value" ? "1D" : "All"}
            height={170}
            holdRangeRoom
            className="rounded-none bg-transparent pt-3 shadow-none"
          />
        )}

      {state === "building" ? null : (
        <p className="border-t border-g-100 px-5 py-3.5 text-label-sm text-g-600">
          Your trades cost {COSTS_SENTENCE}.
        </p>
      )}

      {flagged > 0 && (
        <p className="border-t border-g-100 px-5 py-3.5 text-label-sm text-g-500">
          {flagged === 1 ? "One balance change" : `${flagged} balance changes`}{" "}
          came from outside bluechip. They count at the market price when we found them.
        </p>
      )}
    </section>
  )
}
