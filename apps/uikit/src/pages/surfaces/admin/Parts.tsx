// The admin console's parts, from the base components it will be built from. The console isn't in the web app yet
// (phase 18 builds it); every field here is one of `AdminApi`'s endpoints, nothing more.
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Switch } from "@bluechip/ui/components/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bluechip/ui/components/table"
import { Textarea } from "@bluechip/ui/components/textarea"
import { useState } from "react"

/** Why an admin acts: required on every change (`AdminReason`, 3 to 500 characters), kept in the audit entry. */
export function ReasonField({ invalid = false }: { readonly invalid?: boolean }) {
  const [reason, setReason] = useState(invalid ? "ok" : "Beta tester, asked for more automation runs in support #4127")
  return (
    <Field invalid={invalid || (reason.trim().length > 0 && reason.trim().length < 3)}>
      <FieldLabel required>Reason</FieldLabel>
      <Textarea value={reason} onChange={(event) => setReason(event.target.value)} limit={500} rows={3} />
      <FieldDescription>Written to the user's audit log with your name.</FieldDescription>
      <FieldError match={invalid || undefined}>Say why in a few words: at least 3 characters.</FieldError>
    </Field>
  )
}

const OVERRIDES = [
  {
    key: "automations.runsPerDay",
    noun: "Automation runs",
    value: "200 a day",
    until: "31 Dec 2026",
    reason: "Beta tester",
    setBy: "Ana"
  },
  {
    key: "channels.telegram",
    noun: "Telegram",
    value: "On",
    until: "Until removed",
    reason: "Support case #3980",
    setBy: "Ana"
  }
] as const

/** A user's overrides on top of their plan (`Override`): what, the value, until when, why and who set it. */
export function OverridesTable({ empty = false }: { readonly empty?: boolean }) {
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-e2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Entitlement</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Until</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Set by</TableHead>
            <TableHead>
              <span className="sr-only">Remove</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {empty ?
            (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-g-500">
                  No overrides: the plan's entitlements apply.
                </TableCell>
              </TableRow>
            ) :
            OVERRIDES.map((override) => (
              <TableRow key={override.key}>
                <TableCell>
                  <span className="grid">
                    <b className="font-[550]">{override.noun}</b>
                    <code className="text-caption text-g-500">{override.key}</code>
                  </span>
                </TableCell>
                <TableCell>{override.value}</TableCell>
                <TableCell>{override.until}</TableCell>
                <TableCell>{override.reason}</TableCell>
                <TableCell>{override.setBy}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" className="text-loss">Remove</Button>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  )
}

const KEYS = [
  { value: "automations.runsPerDay", label: "Automation runs a day" },
  { value: "intents.agentPerDay", label: "Agent trades a day" },
  { value: "agents.max", label: "Agents" },
  { value: "channels.telegram", label: "Telegram" }
]

/** Setting an override (`setOverride`): the entitlement, its value, until when, and the reason. */
export function OverrideForm() {
  return (
    <form className="grid gap-4 rounded-lg bg-white p-5 shadow-e2" onSubmit={(event) => event.preventDefault()}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Entitlement</FieldLabel>
          <Select items={KEYS} defaultValue="automations.runsPerDay">
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEYS.map((key) => <SelectItem key={key.value} value={key.value}>{key.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>Value</FieldLabel>
          <Input inputMode="numeric" defaultValue="200" />
          <FieldDescription>The plan allows 50.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel>Until</FieldLabel>
          <Input type="date" defaultValue="2026-12-31" />
          <FieldDescription>Empty: until removed.</FieldDescription>
        </Field>
      </div>
      <ReasonField />
      <Button type="submit" className="justify-self-start">Set override</Button>
    </form>
  )
}

const SWITCHES = [
  { name: "trading", label: "Trading", what: "Every trade, or only some stocks'." },
  { name: "sponsorship", label: "Sponsored gas", what: "Trades pay their own gas while it's off." },
  { name: "automations", label: "Automations", what: "No automation runs while it's off." },
  { name: "assistant", label: "Assistant", what: "The assistant answers that it's paused." },
  { name: "telegram", label: "Telegram bot", what: "The bot stops answering and sending." }
] as const

/** The global switches (`switches`, `setSwitch`): each on, or off with why and who turned it off. */
export function SwitchesTable({ tradingOff = false }: { readonly tradingOff?: boolean }) {
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-e2">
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
            const off = tradingOff && each.name === "trading"
            return (
              <TableRow key={each.name}>
                <TableCell>
                  <span className="grid">
                    <b className="font-[550]">{each.label}</b>
                    <span className="text-caption text-g-500">{each.what}</span>
                  </span>
                </TableCell>
                <TableCell>
                  {off ?
                    <StatusPill tone="negative">Off for NVDA</StatusPill> :
                    <StatusPill tone="positive">On</StatusPill>}
                </TableCell>
                <TableCell className="text-g-600">{off ? "Halted on Nasdaq, Ana at 14:02" : "None"}</TableCell>
                <TableCell className="text-right">
                  <Switch checked={!off} aria-label={`${each.label} on`} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** Support's look at a user's audit log (`audit`): read only, with the reason written as `support.view`. */
export function SupportLookForm() {
  return (
    <form className="grid gap-4 rounded-lg bg-white p-5 shadow-e2" onSubmit={(event) => event.preventDefault()}>
      <Field>
        <FieldLabel>User</FieldLabel>
        <Input placeholder="usr_01JD…" defaultValue="usr_01JDX3Q8MAYA" className="font-mono" />
      </Field>
      <ReasonField />
      <Button type="submit" variant="secondary" className="justify-self-start">Open the audit log</Button>
    </form>
  )
}
