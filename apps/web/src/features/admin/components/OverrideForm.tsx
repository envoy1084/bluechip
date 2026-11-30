import type { UserId } from "@bluechip/domain/Ids"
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
import { useState } from "react"
import { ENTITLEMENT_KEYS, entitlementLabel, entitlementValueText } from "../../../lib/entitlementWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { setOverrideAtom, usageChanged } from "../atoms/admin.ts"
import { type AdminRole, changeBlocked } from "../model/adminAccess.ts"
import { valueAsInput, valueInput } from "../model/entitlementText.ts"
import { checkOverride } from "../model/overrideDraft.ts"
import { SupportNote } from "./SupportNote.tsx"

const KEY_ITEMS = ENTITLEMENT_KEYS.map((key) => ({ value: key, label: entitlementLabel(key) }))
const FLAG_ITEMS = [{ value: "on", label: "On" }, { value: "off", label: "Off" }]

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: localTimeZone(), year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())

/** Setting an override: the entitlement, its value in its own unit, until when, and the reason it won't go without. */
export function OverrideForm({ userId, usage, role }: Readonly<{ userId: UserId; usage: PlanUsage; role: AdminRole }>) {
  const setOverride = useAtomSet(setOverrideAtom, { mode: "promise" })
  const [key, setKey] = useState<EntitlementKey>("agents.max")
  const [value, setValue] = useState(() => valueAsInput("agents.max", usage.entitlements["agents.max"]))
  const [until, setUntil] = useState("")
  const [reason, setReason] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  // Each saved override starts a fresh form, so the emptied reason isn't flagged as missing.
  const [round, setRound] = useState(0)

  const blocked = changeBlocked(role)
  const input = valueInput(key)

  const pick = (next: EntitlementKey) => {
    setKey(next)
    setValue(valueAsInput(next, usage.entitlements[next]))
    setSaved(null)
  }

  const submit = () => {
    const checked = checkOverride({ key, value, until, reason }, today())
    if (checked._tag === "Invalid") return setErrors(checked.problems)

    setErrors({})
    setSaving(true)
    setFailed(false)
    setOverride({
      params: { id: userId },
      payload: { requestId: crypto.randomUUID() as never, ...checked.change },
      reactivityKeys: usageChanged
    }).then(
      () => {
        setSaved(`${entitlementLabel(key)} set to ${entitlementValueText(key, checked.change.value)}.`)
        setReason("")
        setRound(round + 1)
        setSaving(false)
      },
      () => {
        setFailed(true)
        setSaving(false)
      }
    )
  }

  return (
    <Form
      key={round}
      aria-label="Set an override"
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      errors={errors}
      onFormSubmit={submit}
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
        <Field name="value">
          <FieldLabel>{input._tag === "Number" ? `Value, in ${input.unit}` : "Value"}</FieldLabel>
          {input._tag === "Flag" ?
            (
              <Select
                items={FLAG_ITEMS}
                value={value}
                onValueChange={(next) => next !== null && setValue(next)}
                disabled={blocked !== null}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FLAG_ITEMS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
                </SelectContent>
              </Select>
            ) :
            (
              <Input
                value={value}
                onChange={(event) => setValue(event.currentTarget.value)}
                inputMode={input._tag === "Number" ? "decimal" : "text"}
                disabled={blocked !== null}
              />
            )}
          <FieldDescription>The plan gives {entitlementValueText(key, FREE_PLAN.entitlements[key])}.</FieldDescription>
          <FieldError />
        </Field>
        <Field name="until">
          <FieldLabel>Until</FieldLabel>
          <Input
            type="date"
            value={until}
            min={today()}
            onChange={(event) => setUntil(event.currentTarget.value)}
            disabled={blocked !== null}
          />
          <FieldDescription>To the end of that day. Empty: until removed.</FieldDescription>
          <FieldError />
        </Field>
      </div>
      <AdminReasonField
        value={reason}
        onValueChange={setReason}
        placeholder="Asked for more agents in support #4127"
        disabled={blocked !== null}
      />
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't save the override. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving} disabled={blocked !== null}>Set override</Button>
        {blocked === null ?
          saved === null ? null : <output className="text-label-sm text-gain">{saved}</output> :
          <SupportNote />}
      </div>
    </Form>
  )
}
