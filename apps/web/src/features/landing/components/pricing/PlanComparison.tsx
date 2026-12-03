import { cn } from "@bluechip/ui/lib/cn"
import { comparisonRows, PLAN_NAMES, planTitle } from "../../../../lib/planOffers.ts"

/**
 * Everything each plan includes, one entitlement a row, in the catalog's order and words. On a phone each row
 * restacks, its name over the three plans' values, under the plans' names held below the page's bar.
 */
export function PlanComparison() {
  return (
    <div className="rounded-2xl bg-white shadow-e2 sm:overflow-x-auto">
      <table className="w-full border-collapse text-left text-label max-sm:block sm:min-w-[560px]">
        <caption className="sr-only">What each plan includes</caption>
        <thead className="max-sm:sticky max-sm:top-16 max-sm:z-1 max-sm:block max-sm:rounded-t-2xl max-sm:bg-white/90 max-sm:backdrop-blur">
          <tr className="border-b border-g-100 max-sm:grid max-sm:grid-cols-3">
            <th scope="col" className="px-5 py-4 font-semibold text-g-500 max-sm:hidden">
              <span className="sr-only">What</span>
            </th>
            {PLAN_NAMES.map((plan) => (
              <th
                key={plan}
                scope="col"
                className={cn(
                  "px-5 py-4 text-body-sm font-semibold max-sm:px-4 max-sm:py-3",
                  plan === "plus" && "text-blue"
                )}
              >
                {planTitle(plan)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {comparisonRows().map((row) => (
            <tr key={row.key} className="border-b border-g-100 last:border-b-0 max-sm:grid max-sm:grid-cols-3">
              <th scope="row" className="px-5 py-3.5 font-normal text-g-600 max-sm:col-span-3 max-sm:px-4 max-sm:pb-1">
                {row.label}
              </th>
              {PLAN_NAMES.map((plan) => (
                <td key={plan} className="px-5 py-3.5 font-medium tabular-nums max-sm:px-4 max-sm:pt-0">
                  {row.values[plan]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
