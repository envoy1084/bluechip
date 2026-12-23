// The audit log (`features/audit/` in the web): filters, then the log as a table by day, each entry opening its
// record; or a skeleton, a problem, nothing yet, or nothing that matches. The search looks through the example's
// entries as the web's looks through those loaded.
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { DatePicker } from "@bluechip/ui/components/date-picker"
import { InputGroup, InputGroupButton, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { type ReactNode, useState } from "react"
import { AuditRow, DAYS } from "./AuditRow.tsx"

const TYPES = [
  { value: "all", label: "Everything", icon: "layers" },
  { value: "intent", label: "Trades", icon: "chart-line" },
  { value: "agent", label: "Agents", icon: "agent" },
  { value: "automation", label: "Automations", icon: "zap" },
  { value: "withdrawal", label: "Money", icon: "wallet" },
  { value: "auth", label: "Sign-ins", icon: "desktop" },
  { value: "owner", label: "Passkeys", icon: "key" },
  { value: "recoveryKey", label: "Recovery keys", icon: "fingerprint" },
  { value: "recovery", label: "Recovery", icon: "shield" },
  { value: "channel", label: "Chats", icon: "chat" }
] as const satisfies ReadonlyArray<{ value: string; label: string; icon: IconName }>

type AuditType = (typeof TYPES)[number]["value"]

const RANGES = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom range" }
]

const AGENTS = [{ value: "all", label: "All agents" }, { value: "nimbus", label: "Nimbus" }]

const head =
  "sticky top-0 z-2 border-y border-g-100 bg-g-50/95 py-2 text-left text-caption font-semibold text-g-500 backdrop-blur-sm"

type Days = typeof DAYS

/** The log as a table under its header, entries under their day with the day's count, then the footer. */
function AuditTable({ days, footer }: { readonly days: Days; readonly footer: ReactNode }) {
  return (
    <div className="rounded-lg bg-white shadow-e2">
      <table className="w-full border-separate border-spacing-0 text-body-sm">
        <caption className="sr-only">Audit log</caption>
        <thead className="max-md:hidden">
          <tr>
            <th scope="col" className={`${head} rounded-tl-lg pr-2 pl-4`}>When</th>
            <th scope="col" className={`${head} px-2`}>Who</th>
            <th scope="col" className={`${head} px-2`}>What happened</th>
            <th scope="col" className={`${head} px-2`}>About</th>
            <th scope="col" className={`${head} rounded-tr-lg pr-3`}>
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        {days.map(([day, entries], index) => (
          <tbody key={day} aria-label={day}>
            <tr>
              <th
                scope="colgroup"
                colSpan={5}
                className="border-b border-g-100 bg-white px-4 pt-4 pb-1.5 text-left text-caption font-semibold tracking-[0.02em] text-g-500 uppercase"
              >
                <span className="flex items-baseline justify-between gap-3">
                  {day}
                  <span className="font-medium tracking-normal normal-case text-g-400 tabular-nums">
                    {entries.length} {entries.length === 1 ? "entry" : "entries"}
                  </span>
                </span>
              </th>
            </tr>
            {entries.map((entry, at) => <AuditRow key={entry.id} entry={entry} open={index === 0 && at === 0} />)}
          </tbody>
        ))}
      </table>
      {footer}
    </div>
  )
}

/** While the log is read: rows shaped as the table's. */
function AuditSkeleton({ rows = 6 }: { readonly rows?: number }) {
  return (
    <div aria-busy className="grid">
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid grid-cols-[minmax(0,1fr)] items-center gap-4 border-b border-g-100 px-4 py-3 last:border-b-0 md:grid-cols-[80px_140px_minmax(0,1fr)_150px]"
        >
          <SkeletonBlock className="h-3.5 w-14 max-md:hidden" />
          <SkeletonBlock className="h-3.5 w-24 max-md:hidden" />
          <span className="flex items-center gap-3">
            <SkeletonBlock className="size-7 rounded-[8px]" />
            <SkeletonBlock className="h-3.5 w-3/5" />
          </span>
          <SkeletonBlock className="h-3.5 w-20 max-md:hidden" />
        </div>
      ))}
    </div>
  )
}

/** An empty state inside the log's card: what's empty and why, and the way out. */
function AuditEmpty(
  { title, children, action }: { readonly title: string; readonly children: string; readonly action?: ReactNode }
) {
  return (
    <div className="rounded-lg bg-white shadow-e2">
      <IllustratedEmpty illustration="notebook" size={110} variant="plain" compact title={title} action={action}>
        {children}
      </IllustratedEmpty>
    </div>
  )
}

/** The log's filters: the kind in tabs, then a search, the agent that acted and the days. */
function AuditToolbar({ type, onType, search, onSearch }: {
  readonly type: AuditType
  readonly onType: (type: AuditType) => void
  readonly search: string
  readonly onSearch: (search: string) => void
}) {
  const [range, setRange] = useState("any")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")

  return (
    <div className="grid gap-3">
      <FilterTabs label="Kind" value={type} onChange={onType} options={TYPES} />
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup size="sm" className="min-w-[200px] flex-1 bg-white">
          <Icon name="search" size={16} />
          <InputGroupInput
            type="search"
            value={search}
            onChange={(event) => onSearch(event.currentTarget.value)}
            placeholder="Search the log"
            aria-label="Search the log"
            autoComplete="off"
          />
          {search === "" ? null : (
            <InputGroupButton aria-label="Clear the search" onClick={() => onSearch("")}>
              <Icon name="close" size={14} />
            </InputGroupButton>
          )}
        </InputGroup>
        <Select items={AGENTS} defaultValue="all">
          <SelectTrigger size="sm" aria-label="Done by" className="w-[180px] bg-white max-sm:grow">
            <Icon name="agent" size={14} className="shrink-0 text-g-500" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AGENTS.map((agent) => <SelectItem key={agent.value} value={agent.value}>{agent.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select items={RANGES} value={range} onValueChange={(next) => next !== null && setRange(next)}>
          <SelectTrigger size="sm" aria-label="Days" className="w-[160px] bg-white max-sm:grow">
            <Icon name="calendar" size={14} className="shrink-0 text-g-500" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {range === "custom" ?
          (
            <div className="flex items-center gap-1.5 text-label-sm text-g-500">
              <DatePicker
                size="sm"
                aria-label="From"
                placeholder="From"
                className="w-[150px] bg-white"
                value={from}
                {...(to === "" ? {} : { max: to })}
                onValueChange={setFrom}
              />
              <span aria-hidden>to</span>
              <DatePicker
                size="sm"
                aria-label="To"
                placeholder="To"
                className="w-[150px] bg-white"
                value={to}
                {...(from === "" ? {} : { min: from })}
                onValueChange={setTo}
              />
            </div>
          ) :
          null}
      </div>
    </div>
  )
}

export type AuditState = "ready" | "loading" | "empty" | "failed"

/** The log with its filters, in a state; a kind or a search with nothing in it says so, with the way back. */
export function AuditLog({ state = "ready" }: { readonly state?: AuditState }) {
  const [type, setType] = useState<AuditType>("all")
  const [search, setSearch] = useState("")
  const icon = TYPES.find((each) => each.value === type)?.icon
  const words = search.trim().toLowerCase()

  const byType = DAYS.map(([day, entries]) =>
    [day, entries.filter((entry) => type === "all" || entry.icon === icon)] as const
  ).filter(([, entries]) => entries.length > 0)
  const shown = byType.map(([day, entries]) =>
    [
      day,
      entries.filter((entry) => words === "" || `${entry.what} ${entry.about ?? ""}`.toLowerCase().includes(words))
    ] as const
  ).filter(([, entries]) => entries.length > 0)
  const all = byType.reduce((sum, [, entries]) => sum + entries.length, 0)
  const count = shown.reduce((sum, [, entries]) => sum + entries.length, 0)

  const body = () => {
    if (state === "loading") {
      return (
        <div className="rounded-lg bg-white shadow-e2">
          <AuditSkeleton />
        </div>
      )
    }
    if (state === "failed") {
      return (
        <div className="rounded-lg bg-white shadow-e2">
          <LoadProblem what="the audit log" onRetry={() => undefined} size="sm" />
        </div>
      )
    }
    if (state === "empty" || byType.length === 0) {
      const filtered = type !== "all"
      return (
        <AuditEmpty
          title={filtered ? "Nothing matches" : "Nothing here yet"}
          action={filtered
            ? <Button variant="secondary" size="sm" onClick={() => setType("all")}>Clear filters</Button>
            : undefined}
        >
          {filtered ?
            "Nothing your account did matches these filters." :
            "What you, your agents and bluechip do to your account shows here."}
        </AuditEmpty>
      )
    }
    if (shown.length === 0) {
      return (
        <AuditEmpty
          title={`No entry matches “${search.trim()}”`}
          action={
            <>
              <Button variant="secondary" size="sm" onClick={() => setSearch("")}>Clear the search</Button>
              <Button variant="ghost" size="sm">Show older</Button>
            </>
          }
        >
          The search looks through the entries loaded so far. Show older ones to search further back.
        </AuditEmpty>
      )
    }
    return (
      <AuditTable
        days={shown}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg px-4 py-2.5 text-label-sm text-g-500">
            <span className="tabular-nums">
              {words === "" ?
                `${count} ${count === 1 ? "entry" : "entries"} so far` :
                `${count} of ${all} loaded ${all === 1 ? "entry" : "entries"} match`}
            </span>
            <Button variant="ghost" size="sm">
              Show older<Icon name="chevron-down" size={14} />
            </Button>
          </div>
        }
      />
    )
  }

  return (
    <div className="grid gap-[18px]">
      <div className="flex justify-end">
        <Button variant="secondary" size="sm">
          <Icon name="download" size={14} />Export
        </Button>
      </div>
      <AuditToolbar type={type} onType={setType} search={search} onSearch={setSearch} />
      {body()}
    </div>
  )
}
