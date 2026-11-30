// The admin console's parts, from the components it will be built from. Every field is one of `AdminApi`'s
// endpoints: a user's overrides, setting one, the global switches and support's look at a user's audit log.
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldDescription, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Switch } from "@bluechip/ui/components/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bluechip/ui/components/table"
import { useState } from "react"

export interface Override {
  readonly key: string
  readonly noun: string
  readonly value: string
  readonly until: string
  readonly reason: string
}

export const OVERRIDES: ReadonlyArray<Override> = [
  { key: "automations.runsPerDay", noun: "Automation runs", value: "200", until: "31 Dec 2026", reason: "Beta tester" },
  { key: "channels.telegram", noun: "Telegram", value: "On", until: "Until removed", reason: "Support case #3980" }
]

const KEYS = [
  { value: "automations.runsPerDay", label: "Automation runs a day", plan: "50" },
  { value: "intents.agentPerDay", label: "Agent trades a day", plan: "20" },
  { value: "agents.max", label: "Agents", plan: "3" }
]

/** A user's overrides on top of their plan: what, the value, until when and why, each to remove. */
export function OverridesTable({ overrides, onRemove }: {
  readonly overrides: ReadonlyArray<Override>
  readonly onRemove: (key: string) => void
}) {
  return (
    <div className="relative overflow-x-auto rounded-lg bg-white shadow-e2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Entitlement</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Until</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>
              <span className="sr-only">Remove</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {overrides.length === 0 ?
            (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-g-500">
                  No overrides: the plan applies.
                </TableCell>
              </TableRow>
            ) :
            overrides.map((override) => (
              <TableRow key={override.key}>
                <TableCell>
                  <span className="grid">
                    <b className="font-[550]">{override.noun}</b>
                    <code className="text-caption text-g-500">{override.key}</code>
                  </span>
                </TableCell>
                <TableCell>{override.value}</TableCell>
                <TableCell className="whitespace-nowrap">{override.until}</TableCell>
                <TableCell>{override.reason}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" className="text-loss" onClick={() => onRemove(override.key)}>
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Setting an override: the entitlement, its value, until when, and the reason it won't save without. */
export function OverrideForm({ onSet }: { readonly onSet: (override: Override) => void }) {
  const [key, setKey] = useState(KEYS[0]!.value)
  const picked = KEYS.find((each) => each.value === key) ?? KEYS[0]!

  return (
    <Form
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      onFormSubmit={(values) => {
        const until = String(values["until"] ?? "")
        onSet({
          key,
          noun: picked.label,
          value: String(values["value"] ?? ""),
          until: until === "" ? "Until removed" : until,
          reason: String(values["reason"] ?? "").trim()
        })
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Entitlement</FieldLabel>
          <Select items={KEYS} value={key} onValueChange={(next) => next !== null && setKey(next)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEYS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field name="value">
          <FieldLabel>Value</FieldLabel>
          <Input inputMode="numeric" defaultValue="200" />
          <FieldDescription>The plan allows {picked.plan}.</FieldDescription>
        </Field>
        <Field name="until">
          <FieldLabel>Until</FieldLabel>
          <Input type="date" defaultValue="2026-12-31" />
          <FieldDescription>Empty: until removed.</FieldDescription>
        </Field>
      </div>
      <AdminReasonField placeholder="Asked for more automation runs in support #4127" />
      <Button type="submit" className="justify-self-start">Set override</Button>
    </Form>
  )
}

const SWITCHES = [
  { name: "trading", label: "Trading" },
  { name: "sponsorship", label: "Sponsored gas" },
  { name: "automations", label: "Automations" },
  { name: "assistant", label: "Assistant" },
  { name: "telegram", label: "Telegram bot" }
] as const

type SwitchName = (typeof SWITCHES)[number]["name"]

/** The global switches: each on, or off with why. Turning one off asks for the reason first. */
export function SwitchesTable({ initiallyOff }: { readonly initiallyOff: ReadonlyArray<SwitchName> }) {
  const [off, setOff] = useState<Readonly<Partial<Record<SwitchName, string>>>>(
    Object.fromEntries(initiallyOff.map((name) => [name, "Halted on Nasdaq"]))
  )
  const [asking, setAsking] = useState<SwitchName | null>(null)

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="relative overflow-x-auto rounded-lg bg-white shadow-e2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Switch</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Why</TableHead>
              <TableHead>
                <span className="sr-only">On or off</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {SWITCHES.map((each) => {
              const reason = off[each.name]
              return (
                <TableRow key={each.name}>
                  <TableCell className="font-[550]">{each.label}</TableCell>
                  <TableCell>
                    {reason === undefined ?
                      <StatusPill tone="positive">On</StatusPill> :
                      <StatusPill tone="negative">Off</StatusPill>}
                  </TableCell>
                  <TableCell className="text-g-600">{reason ?? "None"}</TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={reason === undefined && asking !== each.name}
                      aria-label={`${each.label} on`}
                      onCheckedChange={(on) => {
                        if (!on) return setAsking(each.name)
                        const { [each.name]: _, ...rest } = off
                        setOff(rest)
                      }}
                    />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {asking === null ? null : (
        <Form
          className="gap-4 rounded-lg bg-white p-5 shadow-e2"
          onFormSubmit={(values) => {
            setOff({ ...off, [asking]: String(values["reason"] ?? "").trim() })
            setAsking(null)
          }}
        >
          <AdminReasonField label={`Why turn off ${SWITCHES.find((each) => each.name === asking)?.label}?`} />
          <div className="flex gap-2">
            <Button type="submit" variant="danger">Turn off</Button>
            <Button type="button" variant="ghost" onClick={() => setAsking(null)}>Keep it on</Button>
          </div>
        </Form>
      )}
    </div>
  )
}

/** Support's read-only look at a user's audit log, with the reason written to that log. */
export function SupportLookForm() {
  const [opened, setOpened] = useState(false)
  return (
    <Form className="gap-4 rounded-lg bg-white p-5 shadow-e2" onFormSubmit={() => setOpened(true)}>
      <Field>
        <FieldLabel>User</FieldLabel>
        <Input placeholder="usr_01JD…" defaultValue="usr_01JDX3Q8MAYA" className="font-mono" />
      </Field>
      <AdminReasonField
        placeholder="Checking a refused trade for support #4127"
        description="Written to their audit log as your look."
      />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary">Open the audit log</Button>
        {opened ? <StatusPill tone="info">Your look is in their log</StatusPill> : null}
      </div>
    </Form>
  )
}
