// The agents page's list (`features/agents/screens/AgentsScreen.tsx`, `components/list/AgentListToolbar.tsx`,
// `UpgradeAgents.tsx`): the update notice, the filter, search and sort, then a card per agent.
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AgentListCard } from "./AgentListCard.tsx"
import { type ExampleAgent, FLOOR, HARBOR, KEEL, MONDAY, NIMBUS, RIDGE } from "./examples.ts"
import { useRetry } from "./useRetry.ts"

type AgentFilter = "all" | "active" | "attention" | "paused" | "notLive" | "expired"

const FILTERS: ReadonlyArray<{ readonly value: AgentFilter; readonly label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "attention", label: "Needs attention" },
  { value: "paused", label: "Paused" },
  { value: "notLive", label: "Not live yet" },
  { value: "expired", label: "Ran out" }
]

const SORTS = [
  { value: "recent", label: "Recent activity" },
  { value: "name", label: "Name" },
  { value: "spent", label: "Spent today" }
]

const AGENTS: ReadonlyArray<ExampleAgent> = [NIMBUS, KEEL, MONDAY, FLOOR, RIDGE, HARBOR]

const shows = (agent: ExampleAgent, filter: AgentFilter) => {
  switch (filter) {
    case "all":
      return true
    case "active":
      return agent.state === "active" || agent.state === "stopped"
    case "attention":
      return agent.state === "needs-approval"
    case "paused":
      return agent.state === "paused"
    case "notLive":
      return agent.state === "unlocked"
    case "expired":
      return agent.state === "expired"
  }
}

const matches = (agent: ExampleAgent, query: string) => {
  const searched = query.trim().toLowerCase()
  return searched === "" || agent.name.toLowerCase().includes(searched) ||
    agent.stocks.some((symbol) => symbol.toLowerCase().includes(searched))
}

/** The list with its toolbar: filtering, searching and sorting work on the example agents. */
function AgentList({ initialQuery = "", upgrade = false }: {
  readonly initialQuery?: string
  readonly upgrade?: boolean
}) {
  const [filter, setFilter] = useState<AgentFilter>("all")
  const [query, setQuery] = useState(initialQuery)
  const [sort, setSort] = useState("recent")

  const found = AGENTS.filter((agent) => matches(agent, query))
  const shown = found.filter((agent) => shows(agent, filter))
  const sorted = sort === "name" ? shown.toSorted((a, b) => a.name.localeCompare(b.name)) : shown
  const filterLabel = FILTERS.find((option) => option.value === filter)!.label
  const searched = query.trim()

  return (
    <div className="grid gap-4">
      {upgrade ?
        (
          <Alert>
            <AlertTitle>A newer rules engine is available</AlertTitle>
            <AlertDescription>
              One agent runs on the earlier one. Updating keeps every rule as it is and what each agent spent today.
            </AlertDescription>
            <AlertAction>
              <Button size="sm">Update</Button>
            </AlertAction>
          </Alert>
        ) :
        null}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5">
        <FilterTabs
          label="Show"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((option) => ({
            ...option,
            count: found.filter((agent) => shows(agent, option.value)).length
          }))}
        />
        <div className="flex min-w-0 flex-[1_1_280px] items-center gap-2 sm:flex-none">
          <InputGroup className="h-[34px] min-w-0 flex-1 bg-white sm:w-[220px]">
            <Icon name="search" size={15} />
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Name or stock"
              aria-label="Search agents"
              autoComplete="off"
            />
          </InputGroup>
          <Select items={SORTS} value={sort} onValueChange={(value) => value !== null && setSort(value)}>
            <SelectTrigger size="sm" aria-label="Sort by" className="w-auto shrink-0 bg-white sm:w-[168px]">
              <span className="flex items-center gap-1.5">
                <Icon name="sort" size={14} className="text-g-500" />
                <SelectValue />
              </span>
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {sorted.length === 0 ?
        (
          <IllustratedEmpty
            illustration="magnifier"
            size={120}
            title="No agents match"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setFilter("all")
                  setQuery("")
                }}
              >
                Show all agents
              </Button>
            }
          >
            {searched === "" ?
              `None of your agents are under "${filterLabel}" right now.` :
              filter === "all" || found.length === 0 ?
              `No agent's name or stocks match "${searched}".` :
              `${
                found.length === 1 ? "One agent matches" : `${found.length} agents match`
              } "${searched}", but none of them are under "${filterLabel}".`}
          </IllustratedEmpty>
        ) :
        (
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {sorted.map((agent) => <AgentListCard key={agent.id} agent={agent} />)}
          </div>
        )}
    </div>
  )
}

const PLACEHOLDER_CARDS = ["a", "b", "c"]

type ListState = "loading" | "error" | "ready"

/** The list's loading and error states; Try again loads it. */
function AgentCards({ initial }: { readonly initial: ListState }) {
  const [state, retry] = useRetry<ListState>(initial, "loading", "ready")

  if (state === "loading") {
    return (
      <div aria-busy className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <SkeletonBlock className="h-9 w-full max-w-[420px] rounded-[10px]" />
          <SkeletonBlock className="h-[34px] w-full rounded-[10px] sm:w-[396px]" />
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {PLACEHOLDER_CARDS.map((id) => <SkeletonBlock key={id} className="h-[109px] w-full rounded-lg" />)}
        </div>
      </div>
    )
  }
  if (state === "error") return <LoadProblem what="your agents" onRetry={retry} />
  return <AgentList />
}

export function AgentListSection() {
  return (
    <KitSection
      name="Agents list"
      purpose="Every agent as a compact card, filtered, searched and sorted."
      source="@bluechip/ui/bluechip/filter-tabs"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Agents",
            render: () => (
              <InContext frame="page">
                <AgentList />
              </InContext>
            )
          },
          {
            label: "A newer rules engine",
            render: () => (
              <InContext frame="page">
                <AgentList upgrade />
              </InContext>
            )
          },
          {
            label: "No match",
            render: () => (
              <InContext frame="page">
                <AgentList initialQuery="Intel" />
              </InContext>
            )
          },
          {
            label: "Loading",
            render: () => (
              <InContext frame="page">
                <AgentCards initial="loading" />
              </InContext>
            )
          },
          {
            label: "Couldn't load",
            render: () => (
              <InContext frame="page">
                <AgentCards initial="error" />
              </InContext>
            )
          },
          {
            label: "One agent, its state loading",
            render: () => (
              <InContext className="max-w-[420px]">
                <AgentListCard agent={NIMBUS} settled={false} />
              </InContext>
            )
          },
          {
            label: "Trades nothing yet",
            render: () => (
              <InContext className="max-w-[420px]">
                <AgentListCard agent={{ ...HARBOR, stocks: [] }} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "The toolbar shows once there are two agents to choose between.",
          "Updating the rules engine keeps every rule and what each agent spent today."
        ]}
      />
    </KitSection>
  )
}
