// The audit log as `AuditScreen` lays it out: filters, then the log as a table by day, each entry opening its record.
import { AccountAvatar, AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { TableCell } from "@bluechip/ui/components/table"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { AppScreen } from "../account-frames/AppScreen.tsx"
import { IllustratedEmpty } from "../account-frames/Empty.tsx"
import { FilterTabs } from "../account-frames/FilterTabs.tsx"

export type AuditState = "log" | "nothing" | "noMatch"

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

const RANGES = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom range" }
]

const AGENTS = [{ value: "all", label: "All agents" }, { value: "nimbus", label: "Nimbus" }]

const TONE = {
  gain: "bg-gain-wash text-gain",
  loss: "bg-loss-wash text-loss",
  warn: "bg-warn-wash text-warn",
  plain: "bg-g-100 text-g-600"
} as const

interface AuditEntry {
  readonly id: string
  readonly when: string
  readonly exact: string
  readonly who: "you" | "agent" | "bluechip"
  readonly whoName: string
  readonly icon: IconName
  readonly tone: keyof typeof TONE
  readonly what: string
  readonly about: string | null
}

const DAYS: ReadonlyArray<readonly [string, ReadonlyArray<AuditEntry>]> = [
  ["Today", [
    {
      id: "a1",
      when: "12 min ago",
      exact: "Mon 30 Nov 2026, 10:02:15",
      who: "agent",
      whoName: "Nimbus",
      icon: "chart-line",
      tone: "loss",
      what: "A policy stopped a trade",
      about: "Buy $120.00 of Nvidia"
    },
    {
      id: "a2",
      when: "2 h ago",
      exact: "Mon 30 Nov 2026, 08:05:41",
      who: "agent",
      whoName: "Nimbus",
      icon: "chart-line",
      tone: "gain",
      what: "A trade filled",
      about: "Buy $50.00 of Nvidia"
    },
    {
      id: "a3",
      when: "3 h ago",
      exact: "Mon 30 Nov 2026, 07:12:03",
      who: "you",
      whoName: "You",
      icon: "desktop",
      tone: "plain",
      what: "Safari on Mac signed in",
      about: "Security"
    }
  ]],
  ["Yesterday", [
    {
      id: "a4",
      when: "21:40",
      exact: "Sun 29 Nov 2026, 21:40:10",
      who: "you",
      whoName: "You",
      icon: "agent",
      tone: "plain",
      what: "You changed Nimbus's policies with Face ID",
      about: "Nimbus"
    },
    {
      id: "a5",
      when: "21:40",
      exact: "Sun 29 Nov 2026, 21:40:18",
      who: "bluechip",
      whoName: "bluechip",
      icon: "agent",
      tone: "gain",
      what: "Nimbus's policies are in force onchain",
      about: "Nimbus"
    }
  ]]
]

const avatarClassName = "size-5 rounded-full [&_canvas]:w-3.5"

function Who({ entry }: { readonly entry: AuditEntry }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {entry.who === "you" ?
        <AccountAvatar size="sm" label="" aria-hidden className={avatarClassName} /> :
        entry.who === "agent" ?
        <AgentAvatar agentId="agt_01JDX4N7NIMBUS" size="sm" className={avatarClassName} /> :
        (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white shadow-e1">
            <LogoMark size={12} aria-hidden />
          </span>
        )}
      <span className="truncate font-[550] text-g-700">{entry.whoName}</span>
    </span>
  )
}

/** One entry as a row: when, who, what happened with its kind's icon, what it was about; it opens its record. */
function AuditRow({ entry, open: initiallyOpen = false }: { readonly entry: AuditEntry; readonly open?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  const cell = "border-b border-g-100 py-2.5 align-middle"

  return (
    <>
      <tr
        data-open={open ? "" : undefined}
        className="group relative transition-colors duration-fast ease-brand hover:bg-g-50 data-open:bg-g-50"
      >
        <TableCell className={`${cell} w-[104px] pr-2 pl-4 whitespace-nowrap text-g-500 tabular-nums max-md:hidden`}>
          <time title={entry.exact}>{entry.when}</time>
        </TableCell>
        <TableCell className={`${cell} w-[170px] max-w-[170px] px-2 max-md:hidden`}>
          <Who entry={entry} />
        </TableCell>
        <TableCell className={`${cell} pr-2 pl-4 whitespace-normal md:pl-2`}>
          <span className="flex min-w-0 items-center gap-3">
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-[8px]", TONE[entry.tone])}>
              <Icon name={entry.icon} size={15} />
            </span>
            <span className="grid min-w-0 gap-0.5">
              <span className="text-[13.5px] leading-snug font-[550] text-ink">{entry.what}</span>
              <span className="truncate text-label-sm text-g-500 md:hidden">
                {entry.whoName}, {entry.when.toLowerCase()}
              </span>
            </span>
          </span>
        </TableCell>
        <TableCell className={`${cell} w-[190px] max-w-[190px] px-2 text-label max-md:hidden`}>
          {entry.about === null
            ? <span className="text-g-400">None</span>
            : <span className="truncate text-g-700">{entry.about}</span>}
        </TableCell>
        <TableCell className={`${cell} w-11 pr-3 pl-1 text-right`}>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Details: ${entry.what}`}
            onClick={() => setOpen(!open)}
            className="inline-grid size-7 cursor-pointer place-items-center rounded-[7px] text-g-400 transition-colors duration-fast ease-brand group-hover:text-g-600 hover:bg-g-100 focus-visible:outline-2 focus-visible:outline-blue"
          >
            <Icon
              name="chevron-down"
              size={16}
              className={cn("transition-transform duration-base ease-brand", open && "rotate-180")}
            />
          </button>
        </TableCell>
      </tr>
      {open ?
        (
          <tr className="bg-g-50">
            <TableCell colSpan={5} className="border-b border-g-100 px-4 pt-1 pb-4 whitespace-normal md:pl-[130px]">
              <div className="grid gap-3 rounded-md bg-white p-3.5 shadow-e1">
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 text-label-sm">
                  <dt className="text-g-500">Who</dt>
                  <dd className="text-g-700">{entry.whoName}</dd>
                  <dt className="text-g-500">When</dt>
                  <dd className="text-g-700">{entry.exact}</dd>
                  <dt className="text-g-500">Agent</dt>
                  <dd className="text-g-700">Nimbus</dd>
                  <dt className="text-g-500">Ids</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {["Entry", "Trade"].map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-1 rounded-full bg-g-50 py-0.5 pr-0.5 pl-2.5 text-g-600 shadow-[inset_0_0_0_1px_var(--color-g-100)]"
                      >
                        {label}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-6"
                          aria-label={`Copy the ${label.toLowerCase()}'s id`}
                        >
                          <Icon name="copy" size={12} />
                        </Button>
                      </span>
                    ))}
                  </dd>
                </dl>
                <pre className="max-h-[280px] overflow-auto rounded-sm bg-g-50 p-3 font-mono text-[12px] leading-relaxed text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-100)]">
                  {`{\n  "policy": "concentration",\n  "reason": "Over 30% of your money in Nvidia"\n}`}
                </pre>
              </div>
            </TableCell>
          </tr>
        ) :
        null}
    </>
  )
}

const head =
  "sticky top-0 z-2 border-y border-g-100 bg-g-50/95 py-2 text-left text-caption font-semibold text-g-500 backdrop-blur-sm"

/** The log as a table under its header, entries under their day with the day's count, then Show older. */
export function AuditTable() {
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
        {DAYS.map(([day, entries], index) => (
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
        <span className="tabular-nums">5 entries so far</span>
        <Button variant="ghost" size="sm">
          Show older<Icon name="chevron-down" size={14} />
        </Button>
      </div>
    </div>
  )
}

/** The log's filters: the kind in tabs, then a search, the agent and the days. */
export function AuditToolbar() {
  const [type, setType] = useState("all")
  return (
    <div className="grid gap-3">
      <FilterTabs label="Kind" value={type} onChange={setType} options={TYPES} />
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

export function AuditScreen({ state = "log" }: { readonly state?: AuditState }) {
  return (
    <AppScreen
      title="Audit log"
      sub="Everything you, your agents and bluechip did"
      width="wide"
      actions={
        <Button variant="secondary" size="sm">
          <Icon name="download" size={14} />
          <span className="max-sm:sr-only">Export</span>
        </Button>
      }
    >
      <AuditToolbar />
      {state === "log" ? <AuditTable /> : (
        <div className="rounded-lg bg-white shadow-e2">
          <IllustratedEmpty
            illustration="notebook"
            size={110}
            variant="plain"
            compact
            title={state === "nothing" ? "Nothing here yet" : "Nothing matches"}
            action={state === "nothing" ? undefined : <Button variant="secondary" size="sm">Clear filters</Button>}
          >
            {state === "nothing" ?
              "What you, your agents and bluechip do to your account shows here." :
              "Nothing your account did matches these filters."}
          </IllustratedEmpty>
        </div>
      )}
    </AppScreen>
  )
}
