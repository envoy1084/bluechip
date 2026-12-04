import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect } from "react"
import { planAtom } from "../../../atoms/plan.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { BackToSettings } from "../../../components/layout/BackToSettings.tsx"
import { previousPage, track } from "../../../lib/analytics.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { templatePath } from "../../../lib/pagePath.ts"
import { savedText } from "../../../lib/planOffers.ts"
import { planLabel, usageItems } from "../../../lib/usageWords.ts"
import { billingAtom } from "../atoms/billing.ts"
import { GasSection } from "../components/GasSection.tsx"
import { PaymentHistory } from "../components/PaymentHistory.tsx"
import { PlanChoices } from "../components/PlanChoices.tsx"
import { planInForceText } from "../model/billingText.ts"
import { overridesNote, planIncludes } from "../model/planText.ts"

/**
 * Your plan: the one in force and until when, what comes next, what a larger plan would have saved you at what you
 * traded in the last 30 days, the three plans to upgrade, renew or switch to, your payments, what you've used, and who
 * pays your trades' gas.
 */
export function PlanScreen() {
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
      />
      {saved === null ? null : <p className="rounded-lg bg-blue-50 px-4 py-3 text-label text-g-700">{saved}</p>}
      {AsyncResult.isSuccess(billing) ?
        (
          <>
            <PlanChoices billing={billing.value} />
            <PaymentHistory payments={billing.value.payments} />
          </>
        ) :
        AsyncResult.isFailure(billing) ?
        <LoadProblem what="your plans and payments" onRetry={refreshBilling} /> :
        (
          // Laid out as the plans will be, heading and cards near their height, so little moves when they arrive.
          <section aria-label="Plans" className="grid gap-4">
            <h2 className="flex min-h-9 items-center text-title-3 font-semibold">Plans</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              {["Free", "Plus", "Pro"].map((name) => (
                <PlanOption
                  key={name}
                  state="loading"
                  name={name}
                  price={null}
                  feeRate=""
                  includes={[]}
                  className="min-h-[460px]"
                />
              ))}
            </div>
          </section>
        )}
      <UsageList items={usageItems(plan.value, timeZone, { guards: false })} />
      <GasSection />
    </AppPage>
  )
}
