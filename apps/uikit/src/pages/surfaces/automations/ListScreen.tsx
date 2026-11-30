// The automations list (`features/automations/screens/AutomationsScreen.tsx`, `components/list/`): how they stand at
// a glance, whose to show and in which state, then one list of them, needing a look first.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Button } from "@bluechip/ui/components/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { type ReactNode, useState } from "react"
import { AppScreen, IllustratedEmpty, LoadProblem } from "../agents/frame.tsx"
import { FilterBar } from "../agents/parts.tsx"
import { AUTOMATIONS, FILTERS, TRIGGERS } from "./examples.ts"
import { AutomationRows, AutomationsOverview } from "./ListRows.tsx"
import { TriggerArt } from "./parts.tsx"

const MARK =
  "grid size-[26px] place-items-center rounded-sm bg-g-50 text-g-600 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.08)]"

const TRADERS = [
  {
    value: "all",
    label: "All agents",
    count: 6,
    mark: (
      <span className={MARK}>
        <Icon name="agents" size={15} />
      </span>
    )
  },
  {
    value: "you",
    label: "You",
    count: 2,
    mark: (
      <span className={MARK}>
        <Icon name="face-id" size={15} />
      </span>
    )
  },
  { value: "agt_nimbus", label: "Nimbus", count: 3, mark: <AgentAvatar agentId="agt_nimbus" size="sm" /> },
  { value: "agt_keel", label: "Keel", count: 1, mark: <AgentAvatar agentId="agt_keel" size="sm" /> }
]

/** Whose automations the list shows: all agents', your own, or one agent's, each with how many it has. */
export function TraderSelect() {
  const [trader, setTrader] = useState("all")
  const picked = TRADERS.find((option) => option.value === trader) ?? TRADERS[0]!

  return (
    <Select value={trader} onValueChange={(value) => value !== null && setTrader(value)}>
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
        {TRADERS.map((option) => (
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

/** No automations yet: what they do, every trigger they can start from with its first example, and the ways in. */
export function NoAutomations({ children, actions }: { readonly children: ReactNode; readonly actions?: ReactNode }) {
  return (
    <section
      aria-label="No automations yet"
      className="grid justify-items-center gap-6 rounded-lg bg-white px-5 py-8 text-center shadow-e2 sm:px-8"
    >
      <div className="grid justify-items-center gap-2">
        <Illustration name="bolt" variant="halftone" size={150} animate className="-my-2" />
        <h2 className="text-[22px] font-semibold tracking-[-0.025em]">No automations yet</h2>
        <p className="max-w-[52ch] text-body-sm text-pretty text-g-600">{children}</p>
      </div>
      <ul aria-label="What can start one" className="grid w-full gap-2.5 text-left sm:grid-cols-2 lg:grid-cols-3">
        {TRIGGERS.map((trigger) => (
          <li key={trigger.type} className="grid">
            <a
              href="#screen"
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md p-3 surface-well transition-shadow duration-fast ease-brand hover:shadow-[inset_0_0_0_1px_var(--color-blue)]"
            >
              <TriggerArt type={trigger.type} />
              <span className="grid gap-0.5">
                <b className="text-[13.5px] font-semibold text-ink">{trigger.title}</b>
                <span className="text-label-sm text-g-600">“{trigger.example}”</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {actions === undefined ? null : <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  )
}

/** The way to a new automation. */
export function NewAutomationButton({ size = "sm" }: { readonly size?: "xs" | "sm" | "md" }) {
  return (
    <Button size={size} {...(size === "xs" ? { variant: "secondary" as const } : {})}>
      <Icon name="plus" size={size === "md" ? 16 : 14} />New automation
    </Button>
  )
}

export type ListState = "loaded" | "loading" | "empty" | "filterEmpty" | "error"

/** The automations page in one of its states. */
export function AutomationsListScreen(
  { state, phone = false }: { readonly state: ListState; readonly phone?: boolean }
) {
  const [filter, setFilter] = useState(state === "filterEmpty" ? "attention" : "all")

  const body = () => {
    switch (state) {
      case "loading":
        return (
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-[184px] w-full rounded-lg" />
            <SkeletonBlock className="h-[260px] w-full rounded-lg" />
          </div>
        )
      case "error":
        return <LoadProblem what="your automations" />
      case "empty":
        return (
          <NoAutomations
            actions={
              <>
                <NewAutomationButton size="md" />
                <Button variant="secondary">
                  <Icon name="chat" size={16} />Ask the assistant
                </Button>
              </>
            }
          >
            Trade on a schedule, a price move or the news, always inside your agent's rules or with your Face ID.
          </NoAutomations>
        )
      case "loaded":
      case "filterEmpty":
        return (
          <>
            <AutomationsOverview attention={state !== "filterEmpty"} />
            <div className="flex flex-wrap items-center gap-2.5">
              <TraderSelect />
              <FilterBar label="Show" value={filter} onChange={setFilter} options={FILTERS} />
            </div>
            {state === "filterEmpty" ?
              (
                <div className="rounded-lg bg-white shadow-e2">
                  <IllustratedEmpty illustration="shield" size={120} variant="plain" title="Nothing needs attention">
                    Every running automation's last run went through, and nothing is stopping it from trading.
                  </IllustratedEmpty>
                </div>
              ) :
              <AutomationRows rows={AUTOMATIONS} showTrader />}
          </>
        )
    }
  }

  return (
    <AppScreen title="Automations" actions={<NewAutomationButton />} width="wide" phone={phone}>
      {body()}
    </AppScreen>
  )
}
