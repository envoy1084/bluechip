// One user's page in the console, part by part: their plan and usage with moving them to another plan
// (`PlanSection.tsx`), their audit log behind a reason (`AuditTrail.tsx`) and removing from their name
// (`NameModeration.tsx`). Every user, entry and value here is an example.
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { type UsageItem, UsageList } from "@bluechip/ui/bluechip/usage-list"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { SupportNote } from "./Overrides.tsx"

const PLANS = [{ value: "free", label: "Free" }, { value: "plus", label: "Plus" }, { value: "pro", label: "Pro" }]

const INCLUDES = [
  "bluechip fee: 0.30%",
  "Agents: 5",
  "Active automations: 5",
  "Time between runs: 60 minutes",
  "Gas settings: sponsored, your cash",
  "Memories: 100",
  "Telegram: On",
  "Chat history: 90 days"
]

const USAGE: ReadonlyArray<UsageItem> = [
  { id: "runs", label: "Automation runs", used: 41, limit: 200, period: "day", resetsAt: "01:00 your time" },
  {
    id: "gas",
    label: "Sponsored gas",
    used: 0.42,
    limit: 1,
    period: "month",
    resetsAt: "1 Jan",
    format: (v) => `$${v.toFixed(2)}`
  },
  { id: "locks", label: "Agent locks and renewals", used: 3, limit: 20, period: "month", resetsAt: "1 Jan" },
  { id: "exports", label: "Exports", used: 1, limit: 2, period: "month", resetsAt: "1 Jan" }
]

/** Moving a user to another plan, with why. */
function AssignPlanForm({ onDone }: Readonly<{ onDone: (plan: string) => void }>) {
  const [plan, setPlan] = useState("free")
  const [problem, setProblem] = useState<string | null>(null)
  const label = PLANS.find((each) => each.value === plan)?.label ?? "Free"

  return (
    <Form
      aria-label="Change plan"
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      onFormSubmit={() => plan === "free" ? setProblem("They're already on Free.") : onDone(label)}
    >
      <Field>
        <FieldLabel>Plan</FieldLabel>
        <Select items={PLANS} value={plan} onValueChange={(next) => next !== null && setPlan(next)}>
          <SelectTrigger className="w-full sm:w-[240px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLANS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <AdminReasonField placeholder="Joined the beta" />
      {problem === null ? null : (
        <Alert variant="warning">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
      <div className="flex gap-2">
        <Button type="submit">Move to {label}</Button>
        <Button type="button" variant="ghost" onClick={() => onDone("Free")}>Cancel</Button>
      </div>
    </Form>
  )
}

/** A user's plan, what it gives them with their overrides, and what they've used of it. */
export function PlanSection({ support = false }: Readonly<{ support?: boolean }>) {
  const [changing, setChanging] = useState(false)
  const [plan, setPlan] = useState("Free")

  return (
    <div className="grid min-w-0 gap-[18px] lg:grid-cols-2 lg:items-start">
      <div className="grid min-w-0 gap-[18px]">
        <PlanCard
          whose="Their plan"
          name={plan}
          summary="Version 1"
          includes={INCLUDES}
          note="2 overrides on top of the plan, below."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {support ? <SupportNote /> : null}
              <Button variant="secondary" size="sm" disabled={support || changing} onClick={() => setChanging(true)}>
                Change plan
              </Button>
            </div>
          }
        />
        {changing ?
          (
            <AssignPlanForm
              onDone={(next) => {
                setPlan(next)
                setChanging(false)
              }}
            />
          ) :
          null}
      </div>
      <UsageList aria-label="Their usage" items={USAGE} />
    </div>
  )
}

interface TrailEntry {
  readonly id: string
  readonly at: string
  readonly actor: string
  readonly actorId: string | null
  readonly action: string
  readonly outcome: "allowed" | "refused" | "failed"
  readonly via: string
  readonly summary: string
  readonly reason: string | null
}

const TRAIL: ReadonlyArray<TrailEntry> = [
  {
    id: "1",
    at: "Wed 23 Dec, 10:02",
    actor: "support",
    actorId: "adm_01JDX4",
    action: "support.look",
    outcome: "allowed",
    via: "the console",
    summary: "Opened their audit log",
    reason: "Checking a refused trade for support #4127"
  },
  {
    id: "2",
    at: "Wed 23 Dec, 09:40",
    actor: "agent",
    actorId: "agt_01JDV2",
    action: "intent.create",
    outcome: "refused",
    via: "an automation",
    summary: "Buy $120.00 of Nvidia",
    reason: "Over its $100 most per trade"
  },
  {
    id: "3",
    at: "Tue 22 Dec, 18:12",
    actor: "user",
    actorId: null,
    action: "agent.pause",
    outcome: "allowed",
    via: "the app",
    summary: "Paused Nimbus",
    reason: null
  }
]

/** One entry as written: when, who (and which of them), the action and its summary, how it ended and why. */
function TrailRow({ entry }: Readonly<{ entry: TrailEntry }>) {
  return (
    <div className="grid gap-1 border-b border-g-100 px-5 py-3 md:grid-cols-[150px_150px_minmax(0,1fr)] md:gap-4">
      <span className="text-label-sm text-g-500 tabular-nums">{entry.at}</span>
      <span className="grid min-w-0 text-label-sm">
        <span className="font-[550] text-g-700">{entry.actor}</span>
        {entry.actorId === null ? null : <code className="truncate text-caption text-g-500">{entry.actorId}</code>}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <code className="text-label-sm font-semibold text-ink">{entry.action}</code>
          {entry.outcome === "allowed" ?
            null :
            <StatusPill tone="negative">{entry.outcome === "refused" ? "Refused" : "Failed"}</StatusPill>}
          <span className="text-caption text-g-400">via {entry.via}</span>
        </span>
        <span className="text-label-sm text-g-700">{entry.summary}</span>
        {entry.reason === null ? null : <span className="text-label-sm text-g-500">Reason: {entry.reason}</span>}
      </span>
    </div>
  )
}

/** A user's audit log behind a reason for looking: the look is written to their log, so it opens only when asked. */
export function AuditTrail({ failing = false }: Readonly<{ failing?: boolean }>) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)

  if (!open) {
    return (
      <Form
        aria-label="Their audit log"
        className="gap-4 rounded-lg bg-white p-5 shadow-e2"
        onFormSubmit={() => failing ? setFailed(true) : setOpen(true)}
      >
        <div className="grid gap-1">
          <h2 className="text-[15px] font-semibold">Their audit log</h2>
          <p className="text-label-sm text-g-500">Everything done for them. Opening it is written to their log.</p>
        </div>
        <AdminReasonField
          label="Why are you looking?"
          placeholder="Checking a refused trade for support #4127"
          description="Written to their audit log as your look."
        />
        {failed ?
          (
            <Alert variant="destructive">
              <AlertDescription>We couldn't open their log. Try again.</AlertDescription>
            </Alert>
          ) :
          null}
        <Button type="submit" variant="secondary" className="justify-self-start">
          <Icon name="eye" size={14} />Open the audit log
        </Button>
      </Form>
    )
  }

  return (
    <section aria-label="Their audit log" className="grid min-w-0 rounded-lg bg-white shadow-e2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-g-100 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Their audit log</h2>
        <StatusPill tone="info">Your look is in their log</StatusPill>
      </div>
      {TRAIL.map((entry) => <TrailRow key={entry.id} entry={entry} />)}
      <div className="flex items-center justify-between gap-2 px-5 py-2.5 text-label-sm text-g-500">
        <span className="tabular-nums">{TRAIL.length} entries</span>
        <span>That's the start of their log.</span>
      </div>
    </section>
  )
}

const REMOVALS = [
  { value: "bio", label: "Their public profile's bio" },
  { value: "name", label: "Their name under bchip.eth" }
]

const DONE: Readonly<Record<string, string>> = {
  bio: "Their bio is gone from their profile.",
  name: "Their name is deleted. Anyone may claim it again."
}

/** Removing a user's bio or their name, for abuse, with why. Support may only look. */
export function NameModeration({ support = false, noName = false }: Readonly<{ support?: boolean; noName?: boolean }>) {
  const [remove, setRemove] = useState("bio")
  const [outcome, setOutcome] = useState<{ readonly ok: boolean; readonly text: string } | null>(null)

  return (
    <section aria-label="Remove from their name" className="grid gap-3">
      {support ? <SupportNote /> : null}
      <Form
        aria-label="Remove from their name"
        className="gap-4 rounded-lg bg-white p-5 shadow-e2"
        onFormSubmit={() =>
          setOutcome(
            noName ?
              { ok: false, text: "They have no name, so there's nothing to remove." } :
              { ok: true, text: DONE[remove] ?? "" }
          )}
      >
        <Field>
          <FieldLabel>Remove</FieldLabel>
          <Select
            items={REMOVALS}
            value={remove}
            disabled={support}
            onValueChange={(next) => next !== null && setRemove(next)}
          >
            <SelectTrigger className="w-full sm:w-[280px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REMOVALS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <AdminReasonField placeholder="Impersonates a company" disabled={support} />
        {outcome === null ? null : (
          <Alert variant={outcome.ok ? "success" : "warning"}>
            <AlertDescription>{outcome.text}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" variant="danger" className="justify-self-start" disabled={support}>
          {remove === "bio" ? "Remove their bio" : "Delete their name"}
        </Button>
      </Form>
    </section>
  )
}
