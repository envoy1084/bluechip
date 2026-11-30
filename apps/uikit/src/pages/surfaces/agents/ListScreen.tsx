// The agents list (`features/agents/screens/AgentsScreen.tsx`): the toolbar, the compact cards, and the page's states.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { AGENT_FILTERS, AGENT_SORTS, AGENTS, type ExampleAgent, NIMBUS } from "./examples.ts"
import { AppScreen, IllustratedEmpty, LoadProblem } from "./frame.tsx"
import { FilterBar } from "./parts.tsx"

const SHOWN_STOCKS = 3

/** The way to a new agent, in the top bar and the empty state. */
export function NewAgentButton({ size = "sm" }: { readonly size?: "sm" | "md" }) {
  return (
    <Button size={size}>
      <Icon name="plus" size={14} />New agent
    </Button>
  )
}

/**
 * One agent in the list, compact: its name and state, how it trades and which stocks, and the one thing worth knowing
 * now. The app draws today's budget as a meter beside its words; the kit shows the words alone.
 */
export function AgentListCard({ agent }: { readonly agent: ExampleAgent }) {
  const hidden = agent.stocks.length - SHOWN_STOCKS

  return (
    <div className="grid content-start rounded-lg bg-white shadow-e2 transition-shadow duration-fast ease-brand hover:shadow-e3">
      <a
        href="#screen"
        className="grid gap-3 rounded-lg p-4 focus-visible:shadow-[0_0_0_2px_var(--color-blue)] focus-visible:outline-none"
      >
        <span className="flex items-center gap-3">
          <AgentAvatar agentId={agent.id} size="md" status={AGENT_STATES[agent.state].dot} />
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="flex items-center justify-between gap-2">
              <b className="truncate text-[15px] font-semibold tracking-[-0.01em]">{agent.name}</b>
              <AgentStatus state={agent.state} />
            </span>
            <span className="flex min-w-0 items-center gap-1 text-label-sm text-g-500">
              <span className="mr-0.5 shrink-0">{agent.trades}</span>
              {agent.stocks.slice(0, SHOWN_STOCKS).map((symbol) => (
                <TickerChip
                  key={symbol}
                  symbol={symbol}
                  size="sm"
                />
              ))}
              {hidden > 0 ? <span className="shrink-0 tabular-nums">+{hidden}</span> : null}
            </span>
          </span>
        </span>
        <span
          className={cn(
            "truncate text-label-sm",
            agent.glanceTone === "attention" ? "font-[550] text-blue" : "text-g-500"
          )}
        >
          {agent.glance}
        </span>
      </a>
      {agent.state === "expired" ?
        (
          <div className="-mt-1 px-4 pb-4">
            <Button size="sm" variant="secondary">
              <Icon name="face-id" size={14} />Renew
            </Button>
          </div>
        ) :
        null}
    </div>
  )
}

/** Which agents to show and in what order: a filter by state with its counts, a search, and the sort. */
export function AgentListToolbar() {
  const [filter, setFilter] = useState("all")
  const [sort, setSort] = useState<string>("recent")

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <FilterBar label="Show" value={filter} onChange={setFilter} options={AGENT_FILTERS} />
      <div className="flex min-w-0 flex-[1_1_280px] items-center gap-2 sm:flex-none">
        <InputGroup className="h-[34px] min-w-0 flex-1 bg-white sm:w-[220px]">
          <Icon name="search" size={15} />
          <InputGroupInput type="search" placeholder="Search by name or stock" aria-label="Search agents" />
        </InputGroup>
        <Select items={AGENT_SORTS} value={sort} onValueChange={(value) => value !== null && setSort(value)}>
          <SelectTrigger size="sm" aria-label="Sort by" className="w-auto shrink-0 bg-white sm:w-[168px]">
            <span className="flex items-center gap-1.5">
              <Icon name="sort" size={14} className="text-g-500" />
              <SelectValue />
            </span>
          </SelectTrigger>
          <SelectContent>
            {AGENT_SORTS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}
            </SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/** The agents page in one of its states. */
export type ListState = "loaded" | "removed" | "loading" | "empty" | "noMatch" | "error"

/** The agents page: the toolbar once there are two agents, then the cards, or its empty, loading or failed state. */
export function AgentsListScreen({ state, phone = false }: { readonly state: ListState; readonly phone?: boolean }) {
  return (
    <AppScreen
      title="Agents"
      actions={state === "empty" ? undefined : <NewAgentButton />}
      width="wide"
      phone={phone}
    >
      {state === "removed" ?
        (
          <Alert variant="success">
            <AlertTitle>{NIMBUS.name} was removed</AlertTitle>
            <AlertDescription>It can never trade again. Your stocks and cash stay yours.</AlertDescription>
            <AlertAction>
              <Button variant="ghost" size="sm">Done</Button>
            </AlertAction>
          </Alert>
        ) :
        null}
      <ListBody state={state} phone={phone} />
    </AppScreen>
  )
}

function ListBody({ state, phone }: { readonly state: ListState; readonly phone: boolean }) {
  const grid = phone ? "grid gap-3.5" : "grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3"

  switch (state) {
    case "loading":
      return (
        <div aria-busy className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <SkeletonBlock className="h-9 w-full max-w-[420px] rounded-[10px]" />
            <SkeletonBlock className="h-[34px] w-full rounded-[10px] sm:w-[396px]" />
          </div>
          <div className={grid}>
            {["a", "b", "c"].map((key) => <SkeletonBlock key={key} className="h-[109px] w-full rounded-lg" />)}
          </div>
        </div>
      )
    case "error":
      return <LoadProblem what="your agents" />
    case "empty":
      return (
        <IllustratedEmpty
          illustration="butterfly"
          size={160}
          title="No agents yet"
          action={
            <>
              <NewAgentButton size="md" />
              <Button variant="secondary">
                <Icon name="chat" size={16} />Ask the assistant
              </Button>
            </>
          }
        >
          Start one from a template. You set its limits, and it trades only once they're locked.
        </IllustratedEmpty>
      )
    case "noMatch":
      return (
        <div className="grid gap-4">
          <AgentListToolbar />
          <IllustratedEmpty
            illustration="magnifier"
            size={120}
            title="No agents match"
            action={<Button variant="secondary">Show all agents</Button>}
          >
            No agent's name or stocks match "Intel".
          </IllustratedEmpty>
        </div>
      )
    case "loaded":
    case "removed":
      return (
        <div className="grid gap-4">
          <AgentListToolbar />
          <div className={grid}>
            {(phone ? AGENTS.slice(0, 4) : AGENTS).map((agent) => <AgentListCard key={agent.id} agent={agent} />)}
          </div>
        </div>
      )
  }
}
