// The automations list (`features/automations/screens/AutomationsScreen.tsx`, `components/list/TraderSelect.tsx`,
// `ListEmpty.tsx`): from four automations, whose to show and in which state, then the rows or why none show.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import { type ReactNode, useState } from "react"
import type { ExampleAutomation } from "./examples.ts"
import { AutomationRow } from "./ListRows.tsx"

export type Filter = "all" | "active" | "paused" | "attention"

const FILTERS: ReadonlyArray<{ readonly value: Filter; readonly label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "attention", label: "Needs attention" }
]

/** Whether a row shows under a filter; a failing one is still active. */
const shows = (automation: ExampleAutomation, filter: Filter): boolean => {
  switch (filter) {
    case "all":
      return true
    case "active":
      return automation.standing === "active" || automation.standing === "failing"
    case "paused":
      return automation.standing === "paused"
    case "attention":
      return automation.attention !== null
  }
}

const FILTER_EMPTY: Readonly<
  Record<
    Exclude<Filter, "all">,
    { readonly illustration: "shield" | "moon" | "sun"; readonly title: string; readonly body: string }
  >
> = {
  active: {
    illustration: "moon",
    title: "Nothing running",
    body: "None of these automations is watching right now. Resume one to start it again."
  },
  paused: { illustration: "sun", title: "Nothing paused", body: "Every one of these automations is running or over." },
  attention: {
    illustration: "shield",
    title: "Nothing needs attention",
    body: "Every running automation's last run went through, and nothing is stopping it from trading."
  }
}

/** A filter that shows none of the automations. */
export function FilterEmpty({ filter }: { readonly filter: Exclude<Filter, "all"> }) {
  const empty = FILTER_EMPTY[filter]
  return (
    <div className="rounded-lg bg-white shadow-e2">
      <IllustratedEmpty illustration={empty.illustration} title={empty.title} size={120}>{empty.body}</IllustratedEmpty>
    </div>
  )
}

const MARK =
  "grid size-[26px] place-items-center rounded-sm bg-g-50 text-g-600 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.08)]"

/** Who an automation trades through, as the select keys it: everyone, you, or an agent's id. */
const traderOf = (automation: ExampleAutomation): string =>
  "agent" in automation.trader ? automation.trader.agent.id : "you"

/** Whose automations the list shows: all agents', your own, or one agent's, each with how many it has. */
function TraderSelect(
  { automations, trader, onChange }: {
    readonly automations: ReadonlyArray<ExampleAutomation>
    readonly trader: string
    readonly onChange: (trader: string) => void
  }
) {
  const options: Array<{ value: string; label: string; mark: ReactNode; count: number }> = [
    {
      value: "all",
      label: "All agents",
      mark: (
        <span className={MARK}>
          <Icon name="agents" size={15} />
        </span>
      ),
      count: automations.length
    }
  ]
  for (const automation of automations) {
    const value = traderOf(automation)
    const known = options.find((option) => option.value === value)
    if (known !== undefined) {
      known.count += 1
      continue
    }
    const { trader: who } = automation
    options.push(
      "agent" in who ?
        {
          value,
          label: who.removed === true ? "A removed agent" : who.agent.name,
          mark: <AgentAvatar seed={who.agent.id} size="sm" removed={who.removed === true} />,
          count: 1
        } :
        {
          value,
          label: "You",
          mark: (
            <span className={MARK}>
              <Icon name="face-id" size={15} />
            </span>
          ),
          count: 1
        }
    )
  }
  const picked = options.find((option) => option.value === trader) ?? options[0]!

  return (
    <Select<string> value={picked.value} onValueChange={(value) => value !== null && onChange(value)}>
      <SelectTrigger size="sm" aria-label="Trades through" className="w-auto max-w-[240px] gap-1.5 pl-1">
        <SelectValue>
          {() => (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              {picked.mark}
              <span className="truncate">{picked.label}</span>
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.mark}
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            <span className="text-label-sm text-g-400 tabular-nums">{option.count}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** The toolbar and the rows; one agent picked hides the trader on each row, and a filter can show none. */
export function AutomationsList(
  { automations, initialFilter = "all" }: {
    readonly automations: ReadonlyArray<ExampleAutomation>
    readonly initialFilter?: Filter
  }
) {
  const [filter, setFilter] = useState<Filter>(initialFilter)
  const [trader, setTrader] = useState("all")
  const theirs = automations.filter((automation) => trader === "all" || traderOf(automation) === trader)
  const shown = theirs.filter((automation) => shows(automation, filter))

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <TraderSelect automations={automations} trader={trader} onChange={setTrader} />
        <FilterTabs
          label="Show"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((option) => ({
            ...option,
            count: theirs.filter((automation) => shows(automation, option.value)).length,
            warn: option.value === "attention"
          }))}
        />
      </div>
      {shown.length === 0 && filter !== "all" ?
        <FilterEmpty filter={filter} /> :
        (
          <ul aria-label="Automations" className="overflow-hidden rounded-lg bg-white shadow-e2">
            {shown.map((automation) => (
              <AutomationRow key={automation.id} automation={automation} showTrader={trader === "all"} />
            ))}
          </ul>
        )}
    </div>
  )
}
