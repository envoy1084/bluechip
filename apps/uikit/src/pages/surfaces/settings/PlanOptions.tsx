// Example: the three plans side by side, as the pricing page and your plan page show them, by the month or the year.
import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { Button } from "@bluechip/ui/components/button"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import type { ReactNode } from "react"
import { useState } from "react"

export type PlanOptionsState = "pricing" | "yours" | "loading"

const PLANS = [
  {
    name: "Free",
    pitch: "Try agents and automations with real money.",
    month: null,
    year: null,
    feeRate: "0.30%",
    includes: ["2 agents", "5 active automations", "$1.00 of sponsored gas a month"]
  },
  {
    name: "Plus",
    pitch: "For a few agents trading every week.",
    month: 9,
    year: 90,
    feeRate: "0.15%",
    includes: ["5 agents", "25 active automations", "$5.00 of sponsored gas a month"]
  },
  {
    name: "Pro",
    pitch: "For running many agents and automations.",
    month: 29,
    year: 290,
    feeRate: "0.05%",
    includes: ["20 agents", "100 active automations", "$15.00 of sponsored gas a month"]
  }
] as const

type Period = "month" | "year"

// What each plan's button says: Get started on pricing; on your plan page, renew Plus, upgrade to Pro.
const actionOf = (state: PlanOptionsState, name: string, period: Period): ReactNode => {
  if (state === "pricing") {
    return <Button variant={name === "Plus" ? "primary" : "secondary"} className="w-full">Get started</Button>
  }
  if (name === "Plus") return <Button variant="secondary" className="w-full">Add a {period} of Plus</Button>
  if (name === "Pro") return <Button className="w-full">Upgrade to Pro</Button>
  return undefined
}

/** The plans to choose from, with the month or year toggle: to sign up from pricing, or to change on your plan page. */
export function PlanOptions({ state }: { readonly state: PlanOptionsState }) {
  const [period, setPeriod] = useState<Period>("month")

  return (
    <div className="grid gap-4">
      <Tabs variant="segmented" value={period} onValueChange={(value) => setPeriod(value as Period)}>
        <TabsList aria-label="Pay by">
          <TabsTab value="month">Monthly</TabsTab>
          <TabsTab value="year">Yearly, two months free</TabsTab>
        </TabsList>
      </Tabs>
      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const yours = state === "yours" && plan.name === "Plus"
          const yearly = plan.year !== null && period === "year"
          const action = actionOf(state, plan.name, period)
          return (
            <PlanOption
              key={plan.name}
              state={state === "loading" ? "loading" : "ready"}
              name={plan.name}
              pitch={plan.pitch}
              price={plan[period]}
              per={`a ${period}`}
              {...(yearly ? { priceNote: `$${(plan.year / 12).toFixed(2)} a month, paid for the year` } : {})}
              feeRate={plan.feeRate}
              includes={plan.includes}
              featured={state === "yours" ? yours : plan.name === "Plus"}
              {...(yours ? { badge: "Your plan" } : {})}
              {...(action === undefined ? {} : { action })}
              {...(state === "yours" && plan.name === "Free" ? { note: "You go back to Free when Plus ends." } : {})}
            />
          )
        })}
      </div>
    </div>
  )
}
