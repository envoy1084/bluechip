// A user's overrides in the console: the table, removing one with why, and the form that sets one. Each mirrors
// `features/admin/components/OverridesTable.tsx` and `OverrideForm.tsx`; the values are examples.
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldDescription, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bluechip/ui/components/table"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"

/** Beside a change support may not make: why its button is off. */
export function SupportNote() {
  return (
    <span className="inline-flex items-center gap-1.5 text-label-sm text-g-500">
      <Icon name="eye" size={14} />
      Support can look, not change
    </span>
  )
}

export interface Override {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly until: string
  readonly reason: string
}

/** Example overrides, as the table words them. */
export const OVERRIDES: ReadonlyArray<Override> = [
  {
    key: "automations.runsPerDay",
    label: "Automation runs a day",
    value: "200",
    until: "Until Thu 31 Dec 2026, 23:59",
    reason: "Beta tester"
  },
  { key: "agents.max", label: "Agents", value: "5", until: "Until removed", reason: "Support case #3980" }
]

/** Entitlements to pick, with the free plan's value and the unit the value is typed in. */
const KEYS = [
  { value: "agents.max", label: "Agents", plan: "2", unit: "agents", start: "2" },
  { value: "automations.runsPerDay", label: "Automation runs a day", plan: "24", unit: "runs", start: "24" },
  { value: "gas.sponsoredUsdPerMonth", label: "Sponsored gas a month", plan: "$1.00", unit: "dollars", start: "1" }
]

/** Removing one override: why, then the button that sends it back to the plan's value. */
function RemoveForm(
  { override, failing, onRemove, onDone }: Readonly<{
    override: Override
    failing: boolean
    onRemove: () => void
    onDone: () => void
  }>
) {
  const [failed, setFailed] = useState(false)

  return (
    <Form
      className="gap-3 rounded-md bg-g-50 p-3.5"
      onFormSubmit={() => failing ? setFailed(true) : onRemove()}
    >
      <AdminReasonField label={`Why remove ${override.label.toLowerCase()}?`} placeholder="The beta ended" />
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't remove it. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" size="sm">Remove override</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Keep it</Button>
      </div>
    </Form>
  )
}

/** A user's overrides on top of their plan: what, the value, until when and why, each to remove with a reason. */
export function OverridesTable(
  { overrides, support = false, failing = false, onRemove }: Readonly<{
    overrides: ReadonlyArray<Override>
    support?: boolean
    failing?: boolean
    onRemove: (key: string) => void
  }>
) {
  const [removing, setRemoving] = useState<string | null>(null)

  return (
    <section aria-label="Overrides" className="grid min-w-0 gap-3 rounded-lg bg-white p-5 shadow-e2">
      {support && overrides.length > 0 ? <SupportNote /> : null}
      {overrides.length === 0 ?
        <p className="text-label text-g-500">No overrides: the plan applies.</p> :
        (
          <div className="relative -mx-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Entitlement</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead className="max-md:hidden">Until</TableHead>
                  <TableHead className="max-md:hidden">Reason</TableHead>
                  <TableHead className="pr-5">
                    <span className="sr-only">Remove</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overrides.flatMap((override) => [
                  <TableRow key={override.key}>
                    <TableCell className="pl-5 whitespace-normal">
                      <span className="grid">
                        <b className="font-[550]">{override.label}</b>
                        <code className="text-caption text-g-500">{override.key}</code>
                        <span className="text-caption text-g-500 md:hidden">{override.until}, {override.reason}</span>
                      </span>
                    </TableCell>
                    <TableCell>{override.value}</TableCell>
                    <TableCell className="whitespace-nowrap max-md:hidden">{override.until}</TableCell>
                    <TableCell className="min-w-[180px] whitespace-normal max-md:hidden">{override.reason}</TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-loss"
                        disabled={support || removing === override.key}
                        onClick={() => setRemoving(override.key)}
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>,
                  removing === override.key ?
                    (
                      <TableRow key={`${override.key}-remove`}>
                        <TableCell colSpan={5} className="px-5 whitespace-normal">
                          <RemoveForm
                            override={override}
                            failing={failing}
                            onRemove={() => {
                              setRemoving(null)
                              onRemove(override.key)
                            }}
                            onDone={() => setRemoving(null)}
                          />
                        </TableCell>
                      </TableRow>
                    ) :
                    null
                ])}
              </TableBody>
            </Table>
          </div>
        )}
    </section>
  )
}

/** Setting an override: the entitlement, its value in its own unit, until when, and the reason it won't go without. */
export function OverrideForm(
  { support = false, failing = false, onSet }: Readonly<{
    support?: boolean
    failing?: boolean
    onSet: (override: Override) => void
  }>
) {
  const [key, setKey] = useState(KEYS[0]!.value)
  const [value, setValue] = useState(KEYS[0]!.start)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const picked = KEYS.find((each) => each.value === key) ?? KEYS[0]!

  return (
    <Form
      aria-label="Set an override"
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      onFormSubmit={(values) => {
        if (failing) return setFailed(true)
        const until = String(values["until"] ?? "")
        setFailed(false)
        setSaved(`${picked.label} set to ${value}.`)
        onSet({
          key,
          label: picked.label,
          value,
          until: until === "" ? "Until removed" : `Until ${until}`,
          reason: String(values["reason"] ?? "").trim()
        })
      }}
    >
      <h2 className="text-[15px] font-semibold">Set an override</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Entitlement</FieldLabel>
          <Select
            items={KEYS}
            value={key}
            disabled={support}
            onValueChange={(next) => {
              if (next === null) return
              setKey(next)
              setValue(KEYS.find((each) => each.value === next)?.start ?? "")
              setSaved(null)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEYS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field name="value">
          <FieldLabel>Value, in {picked.unit}</FieldLabel>
          <Input
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
            inputMode="decimal"
            disabled={support}
          />
          <FieldDescription>The plan gives {picked.plan}.</FieldDescription>
        </Field>
        <Field name="until">
          <FieldLabel>Until</FieldLabel>
          <Input type="date" disabled={support} />
          <FieldDescription>To the end of that day. Empty: until removed.</FieldDescription>
        </Field>
      </div>
      <AdminReasonField placeholder="Asked for more agents in support #4127" disabled={support} />
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't save the override. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={support}>Set override</Button>
        {support ?
          <SupportNote /> :
          saved === null
          ? null
          : <output className="text-label-sm text-gain">{saved}</output>}
      </div>
    </Form>
  )
}
