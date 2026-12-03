import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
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
import { planLabel, usageItems } from "../../../lib/usageWords.ts"
import { GasSection } from "../components/GasSection.tsx"
import { overridesNote, planIncludes } from "../model/planText.ts"

/**
 * Your plan: what it includes as resolved for you, anything bluechip changed for you alone, what you've used, and who
 * pays your trades' gas.
 */
export function PlanScreen() {
  const plan = useAtomValue(planAtom)
  const refresh = useAtomRefresh(planAtom)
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
  return (
    <AppPage title="Your plan" actions={<BackToSettings />}>
      <PlanCard
        name={planLabel(plan.value.plan)}
        includes={planIncludes(plan.value)}
        {...(note === undefined ? {} : { note })}
      />
      <UsageList items={usageItems(plan.value, timeZone)} />
      <GasSection />
    </AppPage>
  )
}
