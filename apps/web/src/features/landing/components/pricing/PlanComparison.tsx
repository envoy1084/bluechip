import { cn } from "@bluechip/ui/lib/cn"
import { comparisonRows, PLAN_NAMES, planTitle } from "../../../../lib/planOffers.ts"

/** Everything each plan includes, one entitlement a row, in the catalog's order and words. */
export function PlanComparison() {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-e2">
      <table className="w-full min-w-[560px] border-collapse text-left text-label">
        <caption className="sr-only">What each plan includes</caption>
        <thead>
          <tr className="border-b border-g-100">
            <th scope="col" className="px-5 py-4 font-semibold text-g-500">
              <span className="sr-only">What</span>
            </th>
            {PLAN_NAMES.map((plan) => (
              <th
                key={plan}
                scope="col"
                className={cn("px-5 py-4 text-body-sm font-semibold", plan === "plus" && "text-blue")}
              >
                {planTitle(plan)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparisonRows().map((row) => (
            <tr key={row.key} className="border-b border-g-100 last:border-b-0">
              <th scope="row" className="px-5 py-3.5 font-normal text-g-600">{row.label}</th>
              {PLAN_NAMES.map((plan) => (
                <td key={plan} className="px-5 py-3.5 font-medium tabular-nums">{row.values[plan]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
