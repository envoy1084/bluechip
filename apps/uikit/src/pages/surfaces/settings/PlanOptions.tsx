// Example: the three plans side by side, as the pricing page shows them (`PricingPlans` in the web's landing feature),
// by the month or the year. Prices, fees and what each includes follow the plans' catalog.
import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { Button } from "@bluechip/ui/components/button"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { useState } from "react"

const PLANS = [
  {
    name: "Free",
    pitch: "Try agents and automations with real money, at bluechip's standard fee.",
    month: null,
    year: null,
    feeRate: "0.30%",
    includes: [
      "2 agents",
      "5 active automations, every hour at most",
      "$1.00 of sponsored gas a month",
      "The assistant on its quick model"
    ]
  },
  {
    name: "Plus",
    pitch: "For a few agents trading every week, at half the fee.",
    month: 9,
    year: 90,
    feeRate: "0.15%",
    includes: [
      "5 agents",
      "25 active automations, every 5 minutes at most",
      "$5.00 of sponsored gas a month",
      "The assistant on its standard model, or its quick one when you pick it"
    ]
  },
  {
    name: "Pro",
    pitch: "For running many agents and automations, at the lowest fee.",
    month: 29,
    year: 290,
    feeRate: "0.05%",
    includes: [
      "20 agents",
      "100 active automations, every minute at most",
      "$15.00 of sponsored gas a month",
      "The assistant on its standard model, or its quick one when you pick it"
    ]
  }
] as const

type Period = "month" | "year"

/** Monthly or yearly, for the plans and the calculator: a year costs ten months. */
export function PeriodToggle(
  { period, onChange }: { readonly period: Period; readonly onChange: (period: Period) => void }
) {
  return (
    <Tabs
      variant="segmented"
      value={period}
      onValueChange={(value) => onChange(value as Period)}
      className="justify-items-center"
    >
      <TabsList aria-label="Pay by">
        <TabsTab value="month">Monthly</TabsTab>
        <TabsTab value="year">Yearly, two months free</TabsTab>
      </TabsList>
    </Tabs>
  )
}

/** The plans to choose from, with the month or year toggle: Free signs up, a paid plan goes to your plan page. */
export function PlanOptions({ state }: { readonly state: "pricing" | "loading" }) {
  const [period, setPeriod] = useState<Period>("month")

  return (
    <div className="grid gap-4">
      <PeriodToggle period={period} onChange={setPeriod} />
      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const price = plan[period]
          return (
            <PlanOption
              key={plan.name}
              state={state === "loading" ? "loading" : "ready"}
              name={plan.name}
              pitch={plan.pitch}
              price={price}
              per={`a ${period}`}
              priceNote={plan.year === null ?
                "No payment, no card" :
                period === "year" ?
                `$${(plan.year / 12).toFixed(2)} a month, paid for the year` :
                "Paid for the month, in USDC"}
              feeRate={plan.feeRate}
              includes={plan.includes}
              featured={plan.name === "Plus"}
              action={
                <Button variant={plan.name === "Plus" ? "primary" : "secondary"} className="w-full">
                  {plan.name === "Free" ? "Get started" : `Choose ${plan.name}`}
                </Button>
              }
            />
          )
        })}
      </div>
    </div>
  )
}
