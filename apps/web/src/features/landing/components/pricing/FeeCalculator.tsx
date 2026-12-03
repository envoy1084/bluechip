import { Usdc } from "@bluechip/domain/market/Units"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { Slider } from "@bluechip/ui/components/slider"
import { cn } from "@bluechip/ui/lib/cn"
import { formatMoney } from "@bluechip/ui/lib/format"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { useState } from "react"
import { usdcDollars } from "../../../../lib/amounts.ts"
import { cheapestPlan, monthCosts, planTitle } from "../../../../lib/planOffers.ts"
import { breakEvenLines } from "../../model/pricing.ts"

const MOST = 100_000
const STEP = 500

/**
 * How much you trade a month, on a slider, against what each plan would cost you for it: its fees plus its price a
 * month (a year's spread over twelve), the cheapest marked. Every figure is the domain's (`monthCosts`).
 */
export function FeeCalculator({ period }: Readonly<{ period: BillingPeriod }>) {
  const [traded, setTraded] = useState(10_000)
  const costs = monthCosts(Usdc.make(BigInt(traded) * BigInt(1_000_000)), period)
  const cheapest = cheapestPlan(costs)
  const most = Math.max(...costs.map((cost) => usdcDollars(cost.total)), 1)

  return (
    <div className="grid gap-8 rounded-2xl bg-white p-6 shadow-e3 sm:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-1">
          <label htmlFor="traded" className="text-label font-semibold text-g-600">You trade, in a month</label>
          <output htmlFor="traded" className="text-display-3 font-semibold tabular-nums">
            <NumberRoll value={traded} format={(value) => formatMoney(value).slice(0, -3)} />
          </output>
        </div>
        <Slider
          id="traded"
          value={traded}
          onValueChange={(value) => setTraded(typeof value === "number" ? value : value[0] ?? 0)}
          min={0}
          max={MOST}
          step={STEP}
          thumbLabels={["What you trade in a month"]}
          showValues={false}
          format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }}
          locale="en-US"
        />
        <ul className="grid gap-1.5 text-label-sm text-g-600">
          {breakEvenLines().map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>

      <ul aria-label="What each plan would cost you" aria-live="polite" className="grid content-center gap-3">
        {costs.map((cost) => {
          const total = usdcDollars(cost.total)
          const best = cost.plan === cheapest
          return (
            <li
              key={cost.plan}
              className={cn(
                "grid gap-2 rounded-lg px-4 py-3.5 transition-colors duration-base",
                best ? "bg-blue-50 shadow-[inset_0_0_0_1px_var(--color-blue-100)]" : "bg-g-50"
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-body-sm font-semibold">
                  {planTitle(cost.plan)}
                  {best ? <span className="text-label-sm font-medium text-blue">Costs least</span> : null}
                </span>
                <span className="text-title-3 font-semibold tabular-nums">
                  <NumberRoll
                    value={total}
                    format={(value) => formatMoney(value)}
                  />
                  <span className="ml-1 text-label font-normal text-g-500">a month</span>
                </span>
              </div>
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-white">
                <span
                  className={cn(
                    "block h-full rounded-full transition-[width] duration-slow ease-brand",
                    best ? "bg-blue" : "bg-g-300"
                  )}
                  style={{ width: `${(total / most) * 100}%` }}
                />
              </span>
              <span className="text-label-sm text-g-500 tabular-nums">
                {formatMoney(usdcDollars(cost.fees))} in fees
                {cost.price > BigInt(0) ? `, ${formatMoney(usdcDollars(cost.price))} for the plan` : ", no plan to pay"}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
