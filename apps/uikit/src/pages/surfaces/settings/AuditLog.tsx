// The audit log: filters, then the log as a table by day, each entry opening its record.
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AuditRow, DAYS } from "./AuditRow.tsx"

const TYPES = [
  { value: "all", label: "Everything", icon: "layers" },
  { value: "intent", label: "Trades", icon: "chart-line" },
  { value: "agent", label: "Agents", icon: "agent" },
  { value: "automation", label: "Automations", icon: "zap" },
  { value: "passkey", label: "Passkeys", icon: "key" },
  { value: "recovery", label: "Recovery", icon: "shield" },
  { value: "device", label: "Devices", icon: "desktop" },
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

/** The log as a table under its header, entries under their day with the day's count, then Show older. */
function AuditTable({ type = "all" }: { readonly type?: AuditType }) {
  const icon = TYPES.find((each) => each.value === type)?.icon
  const days = DAYS.map(([day, entries]) =>
    [day, entries.filter((entry) => type === "all" || entry.icon === icon)] as const
  )
    .filter(([, entries]) => entries.length > 0)
  const count = days.reduce((sum, [, entries]) => sum + entries.length, 0)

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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg px-4 py-2.5 text-label-sm text-g-500">
        <span className="tabular-nums">{count} {count === 1 ? "entry" : "entries"} so far</span>
        <Button variant="ghost" size="sm">
          Show older<Icon name="chevron-down" size={14} />
        </Button>
      </div>
    </div>
  )
}

/** The log's filters: the kind in tabs, then a search, the agent and the days. */
function AuditToolbar({ type, onType }: {
  readonly type: AuditType
  readonly onType: (type: AuditType) => void
}) {
  return (
    <div className="grid gap-3">
      <FilterTabs label="Kind" value={type} onChange={onType} options={TYPES} />
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup size="sm" className="min-w-[200px] flex-1 bg-white">
          <Icon name="search" size={16} />
          <InputGroupInput type="search" placeholder="Search the log" aria-label="Search the log" autoComplete="off" />
        </InputGroup>
        <Select items={AGENTS} defaultValue="all">
          <SelectTrigger size="sm" aria-label="Agent" className="w-[180px] bg-white">
            <Icon name="agent" size={14} className="shrink-0 text-g-500" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AGENTS.map((agent) => <SelectItem key={agent.value} value={agent.value}>{agent.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select items={RANGES} defaultValue="any">
          <SelectTrigger size="sm" aria-label="Days" className="w-[160px] bg-white">
            <Icon name="calendar" size={14} className="shrink-0 text-g-500" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((range) => <SelectItem key={range.value} value={range.value}>{range.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/** The log with its filters; a kind with nothing in it says so, with the way back to everything. */
export function AuditLog() {
  const [type, setType] = useState<AuditType>("all")
  const icon = TYPES.find((each) => each.value === type)?.icon
  const matches = DAYS.some(([, entries]) => entries.some((entry) => type === "all" || entry.icon === icon))

  return (
    <div className="grid gap-[18px]">
      <AuditToolbar type={type} onType={setType} />
      {matches ? <AuditTable type={type} /> : (
        <div className="rounded-lg bg-white shadow-e2">
          <IllustratedEmpty
            illustration="notebook"
            size={110}
            variant="plain"
            compact
            title="Nothing matches"
            action={<Button variant="secondary" size="sm" onClick={() => setType("all")}>Clear filters</Button>}
          >
            Nothing your account did matches these filters.
          </IllustratedEmpty>
        </div>
      )}
    </div>
  )
}
