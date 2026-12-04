import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { buttonVariants } from "@bluechip/ui/components/button"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Link } from "@tanstack/react-router"
import { usdcDollars } from "../../../../lib/amounts.ts"
import {
  dollarsText,
  feeBpsOf,
  feeRateText,
  monthlyPriceOf,
  PLAN_NAMES,
  PLAN_PITCHES,
  planHighlights,
  planTitle,
  priceOf
} from "../../../../lib/planOffers.ts"

/** Monthly or yearly, for the plans and the calculator: a year costs ten months. */
export function PeriodToggle(
  { period, onChange }: Readonly<{ period: BillingPeriod; onChange: (period: BillingPeriod) => void }>
) {
  return (
    <Tabs
      variant="segmented"
      value={period}
      onValueChange={(value) => onChange(value as BillingPeriod)}
      className="justify-items-center"
    >
      <TabsList aria-label="Pay by">
        <TabsTab value="month">Monthly</TabsTab>
        <TabsTab value="year">Yearly, two months free</TabsTab>
      </TabsList>
    </Tabs>
  )
}

/**
 * The three plans side by side, from the catalog: each one's price for the period, its fee per trade and what it
 * includes, with the way in (Free to sign up, a paid plan to your plan page, where it is bought).
 */
export function PricingPlans({ period }: Readonly<{ period: BillingPeriod }>) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {PLAN_NAMES.map((plan) => {
        const price = priceOf(plan, period)
        const yearly = price !== null && period === "year"
        return (
          <PlanOption
            key={plan}
            name={planTitle(plan)}
            pitch={PLAN_PITCHES[plan]}
            price={price === null ? null : usdcDollars(price)}
            per={`a ${period}`}
            priceNote={plan === "free" ?
              "No payment, no card" :
              yearly ?
              `${dollarsText(monthlyPriceOf(plan, period))} a month, paid for the year` :
              "Paid for the month, in USDC"}
            feeRate={feeRateText(feeBpsOf(plan))}
            includes={planHighlights(plan)}
            featured={plan === "plus"}
            action={
              <Link
                to={plan === "free" ? "/welcome" : "/settings/plan"}
                {...(plan === "free" ? {} : { search: { choose: true } })}
                className={buttonVariants({ variant: plan === "plus" ? "primary" : "secondary", className: "w-full" })}
              >
                {plan === "free" ? "Get started" : `Choose ${planTitle(plan)}`}
              </Link>
            }
          />
        )
      })}
    </div>
  )
}
