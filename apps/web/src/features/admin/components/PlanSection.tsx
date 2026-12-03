import { RequestId, type UserId } from "@bluechip/domain/Ids"
import { PlanName } from "@bluechip/domain/plans/Plan"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm } from "@tanstack/react-form"
import { useState } from "react"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { planLabel, usageItems } from "../../../lib/usageWords.ts"
import { assignPlanAtom, usageChanged } from "../atoms/admin.ts"
import { type AdminRole, changeBlocked } from "../model/adminAccess.ts"
import { reasonProblem } from "../model/adminReason.ts"
import { planIncludes } from "../model/usageText.ts"
import { SupportNote } from "./SupportNote.tsx"

const PLAN_ITEMS = PlanName.literals.map((plan) => ({ value: plan, label: planLabel(plan) }))

/** Moving a user to another plan, with why. */
function AssignPlanForm(
  { userId, current, onDone }: Readonly<{ userId: UserId; current: PlanName; onDone: () => void }>
) {
  const assign = useAtomSet(assignPlanAtom, { mode: "promise" })
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm({
    defaultValues: { plan: current, reason: "" },
    onSubmit: ({ value }) => {
      if (value.plan === current) return setProblem(`They're already on ${planLabel(current)}.`)
      setProblem(null)
      return assign({
        params: { id: userId },
        payload: {
          requestId: RequestId.make(crypto.randomUUID()),
          plan: value.plan,
          reason: value.reason.trim(),
          until: null
        },
        reactivityKeys: usageChanged
      }).then(onDone, () => setProblem("We couldn't move them. Nothing changed. Try again."))
    }
  })
  const errors = useFieldErrors(form)

  return (
    <Form
      aria-label="Change plan"
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      errors={errors}
      onFormSubmit={() => void form.handleSubmit()}
    >
      <form.Field name="plan">
        {(field) => (
          <Field>
            <FieldLabel>Plan</FieldLabel>
            <Select
              items={PLAN_ITEMS}
              value={field.state.value}
              onValueChange={(next) => next !== null && field.handleChange(next)}
            >
              <SelectTrigger className="w-full sm:w-[240px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLAN_ITEMS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
      </form.Field>
      <form.Field name="reason" validators={{ onSubmit: ({ value }) => reasonProblem(value, "change") ?? undefined }}>
        {(field) => (
          <AdminReasonField
            value={field.state.value}
            onValueChange={field.handleChange}
            placeholder="Joined the beta"
          />
        )}
      </form.Field>
      {problem === null ? null : (
        <Alert variant="warning">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
      <form.Subscribe selector={(state) => [state.values.plan, state.isSubmitting] as const}>
        {([plan, saving]) => (
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>Move to {planLabel(plan)}</Button>
            <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
          </div>
        )}
      </form.Subscribe>
    </Form>
  )
}

/** A user's plan, what it gives them as resolved with their overrides, and what they've used of it. */
export function PlanSection(
  { userId, usage, role }: Readonly<{ userId: UserId; usage: PlanUsage; role: AdminRole }>
) {
  const [changing, setChanging] = useState(false)
  const blocked = changeBlocked(role)
  const overrides = usage.overrides.length

  return (
    <div className="grid min-w-0 gap-[18px] lg:grid-cols-2 lg:items-start">
      <div className="grid min-w-0 gap-[18px]">
        <PlanCard
          whose="Their plan"
          name={planLabel(usage.plan)}
          summary={`Version ${usage.version}`}
          includes={planIncludes(usage)}
          {...(overrides === 0 ?
            {} :
            { note: `${overrides} ${overrides === 1 ? "override" : "overrides"} on top of the plan, below.` })}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {blocked === null ? null : <SupportNote />}
              <Button
                variant="secondary"
                size="sm"
                disabled={blocked !== null || changing}
                onClick={() => setChanging(true)}
              >
                Change plan
              </Button>
            </div>
          }
        />
        {changing ?
          <AssignPlanForm userId={userId} current={usage.plan} onDone={() => setChanging(false)} /> :
          null}
      </div>
      <UsageList aria-label="Their usage" items={usageItems(usage, localTimeZone())} />
    </div>
  )
}
