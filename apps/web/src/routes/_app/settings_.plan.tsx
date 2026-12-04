import { createFileRoute } from "@tanstack/react-router"
import { gasSettingAtom } from "../../atoms/gas.ts"
import { planAtom } from "../../atoms/plan.ts"
import { billingAtom } from "../../features/settings/atoms/billing.ts"
import { PlanScreen } from "../../features/settings/screens/PlanScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/plan")({
  // `choose` opens Change plan on arrival: the pricing page's Choose Plus and Choose Pro lead here.
  validateSearch: (search: Record<string, unknown>): { choose?: boolean } =>
    search["choose"] === true || search["choose"] === "true" ? { choose: true } : {},
  head: () => pageHead({ title: "Your plan" }),
  loader: () => preload([planAtom, billingAtom, gasSettingAtom]),
  component: PlanRoute
})

function PlanRoute() {
  const { choose } = Route.useSearch()
  return <PlanScreen {...(choose === undefined ? {} : { choose })} />
}
