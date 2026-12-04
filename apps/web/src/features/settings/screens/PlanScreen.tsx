import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect, useState } from "react"
import { planAtom } from "../../../atoms/plan.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { BackToSettings } from "../../../components/layout/BackToSettings.tsx"
import { previousPage, track } from "../../../lib/analytics.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { templatePath } from "../../../lib/pagePath.ts"
import { savedText } from "../../../lib/planOffers.ts"
import { planLabel, usageItems } from "../../../lib/usageWords.ts"
import { billingAtom } from "../atoms/billing.ts"
import { ChangePlanDialog } from "../components/ChangePlanDialog.tsx"
import { GasSection } from "../components/GasSection.tsx"
import { PaymentHistory } from "../components/PaymentHistory.tsx"
import { planInForceText } from "../model/billingText.ts"
import { overridesNote, planIncludes } from "../model/planText.ts"

/**
 * Your plan: the one in force and until when, what comes next, with Change plan (the plans to upgrade, renew or switch
 * to, in a dialog; open on arrival with `choose`) and View all plans (the pricing page), what a larger plan would have
 * saved you at what you traded in the last 30 days, your payments, what you've used, and who pays your trades' gas.
 */
export function PlanScreen({ choose = false }: Readonly<{ choose?: boolean }>) {
  const [changing, setChanging] = useState(choose)
  const plan = useAtomValue(planAtom)
  const billing = useAtomValue(billingAtom)
  const refresh = useAtomRefresh(planAtom)
  const refreshBilling = useAtomRefresh(billingAtom)
  const timeZone = localTimeZone()
  useEffect(() => {
    const from = previousPage()
    track({ _tag: "plan_viewed", from: from === undefined ? "direct" : templatePath(from) })
  }, [])

  if (!AsyncResult.isSuccess(plan)) {
    const state = AsyncResult.isFailure(plan) ? "error" : "loading"
    return (
      <AppPage title="Your plan" actions={<BackToSettings />}>
        <PlanCard state={state} name="" includes={[]} onRetry={refresh} />
        <UsageList state={state} items={[]} onRetry={refresh} />
        <GasSection />
      </AppPage>
    )
  }

  const note = overridesNote(plan.value, timeZone)
  const saved = AsyncResult.isSuccess(billing) ? savedText(billing.value.traded, plan.value.plan) : null
  return (
    <AppPage title="Your plan" actions={<BackToSettings />}>
      <PlanCard
        name={planLabel(plan.value.plan)}
        {...(AsyncResult.isSuccess(billing) ? { summary: planInForceText(billing.value, timeZone) } : {})}
        includes={planIncludes(plan.value)}
        {...(note === undefined ? {} : { note })}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink variant="ghost" size="sm" render={<Link to="/pricing" />}>View all plans</ButtonLink>
            <Button
              size="sm"
              variant={plan.value.plan === "free" ? "primary" : "secondary"}
              disabled={!AsyncResult.isSuccess(billing)}
              onClick={() => setChanging(true)}
            >
              {plan.value.plan === "free" ? "Upgrade" : "Change plan"}
            </Button>
          </div>
        }
      />
      {saved === null ? null : <p className="rounded-lg bg-blue-50 px-4 py-3 text-label text-g-700">{saved}</p>}
      {AsyncResult.isSuccess(billing) ?
        (
          <>
            <ChangePlanDialog billing={billing.value} open={changing} onOpenChange={setChanging} />
            <PaymentHistory payments={billing.value.payments} />
          </>
        ) :
        AsyncResult.isFailure(billing) ?
        <LoadProblem what="your plans and payments" onRetry={refreshBilling} /> :
        null}
      <UsageList items={usageItems(plan.value, timeZone, { guards: false })} />
      <GasSection />
    </AppPage>
  )
}
