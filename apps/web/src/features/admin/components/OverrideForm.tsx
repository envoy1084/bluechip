import { RequestId, type UserId } from "@bluechip/domain/Ids"
import type { EntitlementKey } from "@bluechip/domain/plans/Entitlements"
import { FREE_PLAN } from "@bluechip/domain/plans/Plan"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm, useSelector } from "@tanstack/react-form"
import { useState } from "react"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { ENTITLEMENT_KEYS, entitlementLabel, entitlementValueText } from "../../../lib/entitlementWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { setOverrideAtom, usageChanged } from "../atoms/admin.ts"
import { type AdminRole, changeBlocked } from "../model/adminAccess.ts"
import { valueAsInput, valueInput } from "../model/entitlementText.ts"
import { checkOverride, type OverrideDraft } from "../model/overrideDraft.ts"
import { SupportNote } from "./SupportNote.tsx"

const KEY_ITEMS = ENTITLEMENT_KEYS.map((key) => ({ value: key, label: entitlementLabel(key) }))
const FLAG_ITEMS = [{ value: "on", label: "On" }, { value: "off", label: "Off" }]

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: localTimeZone(), year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())

/** Setting an override: the entitlement, its value in its own unit, until when, and the reason it won't go without. */
export function OverrideForm({ userId, usage, role }: Readonly<{ userId: UserId; usage: PlanUsage; role: AdminRole }>) {
  const setOverride = useAtomSet(setOverrideAtom, { mode: "promise" })
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const blocked = changeBlocked(role)
  const start: OverrideDraft = {
    key: "agents.max",
    value: valueAsInput("agents.max", usage.entitlements["agents.max"]),
    until: "",
    reason: ""
  }

  const form = useForm({
    defaultValues: start,
    validators: {
      onSubmit: ({ value }) => {
        const checked = checkOverride(value, today())
        return checked._tag === "Invalid" ? { fields: checked.problems } : undefined
      }
    },
    onSubmit: ({ value, formApi }) => {
      const checked = checkOverride(value, today())
      if (checked._tag === "Invalid") return
      setFailed(false)
      return setOverride({
        params: { id: userId },
        payload: { requestId: RequestId.make(crypto.randomUUID()), ...checked.change },
        reactivityKeys: usageChanged
      }).then(
        () => {
          setSaved(`${entitlementLabel(value.key)} set to ${entitlementValueText(value.key, checked.change.value)}.`)
          formApi.reset({ ...value, reason: "" })
        },
        () => setFailed(true)
      )
    }
  })
  const errors = useFieldErrors(form)
  const key = useSelector(form.store, (state) => state.values.key)
  const input = valueInput(key)

  const pick = (next: EntitlementKey) => {
    form.setFieldValue("key", next)
    form.setFieldValue("value", valueAsInput(next, usage.entitlements[next]))
    setSaved(null)
  }

  return (
    <Form
      aria-label="Set an override"
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      errors={errors}
      onFormSubmit={() => void form.handleSubmit()}
    >
      <h2 className="text-[15px] font-semibold">Set an override</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Entitlement</FieldLabel>
          <Select
            items={KEY_ITEMS}
            value={key}
            onValueChange={(next) => next !== null && pick(next)}
            disabled={blocked !== null}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEY_ITEMS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <form.Field name="value">
          {(field) => (
            <Field name="value">
              <FieldLabel>{input._tag === "Number" ? `Value, in ${input.unit}` : "Value"}</FieldLabel>
              {input._tag === "Flag" ?
                (
                  <Select
                    items={FLAG_ITEMS}
                    value={field.state.value}
                    onValueChange={(next) => next !== null && field.handleChange(next)}
                    disabled={blocked !== null}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FLAG_ITEMS.map((each) => (
                        <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) :
                (
                  <Input
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                    inputMode={input._tag === "Number" ? "decimal" : "text"}
                    disabled={blocked !== null}
                  />
                )}
              <FieldDescription>
                The plan gives {entitlementValueText(key, FREE_PLAN.entitlements[key])}.
              </FieldDescription>
              <FieldError />
            </Field>
          )}
        </form.Field>
        <form.Field name="until">
          {(field) => (
            <Field name="until">
              <FieldLabel>Until</FieldLabel>
              <Input
                type="date"
                value={field.state.value}
                min={today()}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
                disabled={blocked !== null}
              />
              <FieldDescription>To the end of that day. Empty: until removed.</FieldDescription>
              <FieldError />
            </Field>
          )}
        </form.Field>
      </div>
      <form.Field name="reason">
        {(field) => (
          <AdminReasonField
            value={field.state.value}
            onValueChange={field.handleChange}
            placeholder="Asked for more agents in support #4127"
            disabled={blocked !== null}
          />
        )}
      </form.Field>
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't save the override. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex flex-wrap items-center gap-3">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(saving) => <Button type="submit" loading={saving} disabled={blocked !== null}>Set override</Button>}
        </form.Subscribe>
        {blocked === null ?
          saved === null ? null : <output className="text-label-sm text-gain">{saved}</output> :
          <SupportNote />}
      </div>
    </Form>
  )
}
