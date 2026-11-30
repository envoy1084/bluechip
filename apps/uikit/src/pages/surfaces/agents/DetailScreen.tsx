// An agent's page (`features/agents/screens/AgentScreen.tsx`): its alerts and header, then tabs for its overview,
// automations, journal, results, usage and history. In the app each tab is a route; here they switch in place.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import type { AgentState } from "@bluechip/ui/bluechip/agent-status"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { TabsLink, TabsNav } from "@bluechip/ui/components/tabs"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AgentAutomations } from "../automations/AgentAutomations.tsx"
import type { ExampleAgent } from "./examples.ts"
import { AppScreen, IllustratedEmpty, LoadProblem } from "./frame.tsx"
import { AgentAlerts, AgentHeader, RemoveConfirm } from "./Header.tsx"
import { HistoryTab } from "./HistoryTab.tsx"
import { JournalTab } from "./JournalTab.tsx"
import { OverviewTab } from "./OverviewTab.tsx"
import { ResultsTab } from "./ResultsTab.tsx"
import { UsageTab } from "./UsageTab.tsx"

const TABS = ["Overview", "Automations", "Journal", "Results", "Usage", "History"] as const

export type AgentTab = (typeof TABS)[number]

/** The way to ask the assistant about the agent, in the top bar (it comes from the assistant feature). */
function Ask() {
  return (
    <Button variant="secondary" size="sm">
      <Icon name="chat" size={14} />Ask about it
    </Button>
  )
}

/** One tab's content for the agent in its state. */
function TabBody(
  { tab, agent, state, phone }: {
    readonly tab: AgentTab
    readonly agent: ExampleAgent
    readonly state: AgentState
    readonly phone: boolean
  }
) {
  const ended = state === "expired" || state === "removed"
  switch (tab) {
    case "Overview":
      return <OverviewTab agent={agent} state={state} phone={phone} />
    case "Automations":
      return <AgentAutomations agent={agent} open={!ended} />
    case "Journal":
      return <JournalTab agent={agent} state="loaded" />
    case "Results":
      return <ResultsTab agent={agent} state="loaded" />
    case "Usage":
      return <UsageTab agent={agent} state={ended ? "ended" : state === "stopped" ? "used" : "loaded"} />
    case "History":
      return <HistoryTab agent={agent} />
  }
}

/** The agent's page for `agent` in `state`, opened on `tab`; a draft has no tabs. */
export function AgentDetailScreen({ agent, state, tab = "Overview", phone = false }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  readonly tab?: AgentTab
  readonly phone?: boolean
}) {
  const [current, setCurrent] = useState<AgentTab>(tab)
  const [confirming, setConfirming] = useState(false)

  return (
    <AppScreen
      title={agent.name}
      sub="Agents"
      actions={state === "removed" ? undefined : <Ask />}
      width="wide"
      phone={phone}
    >
      <div className="grid gap-4">
        <AgentAlerts agent={agent} state={state} />
        <AgentHeader agent={agent} state={state} onRemove={() => setConfirming(true)} />
        {confirming ?
          <RemoveConfirm agent={agent} draft={state === "unlocked"} onKeep={() => setConfirming(false)} /> :
          null}
        {state === "unlocked" ? null : (
          <TabsNav aria-label={`${agent.name}'s pages`}>
            {TABS.map((each) => (
              <TabsLink
                key={each}
                href={`#${each.toLowerCase()}`}
                aria-current={each === current ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault()
                  setCurrent(each)
                }}
              >
                {each}
              </TabsLink>
            ))}
          </TabsNav>
        )}
        <div className="grid min-w-0">
          <TabBody tab={state === "unlocked" ? "Overview" : current} agent={agent} state={state} phone={phone} />
        </div>
      </div>
    </AppScreen>
  )
}

/** The page before the agent loads, when it didn't, or when there's no such agent. */
export function AgentPageProblem(
  { kind, phone = false }: { readonly kind: "loading" | "error" | "notFound"; readonly phone?: boolean }
) {
  return (
    <AppScreen
      title={kind === "notFound" ? "Agent not found" : "Agent"}
      width={kind === "notFound" ? "default" : "wide"}
      phone={phone}
    >
      {kind === "loading" ?
        (
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-[112px] w-full rounded-lg" />
            <SkeletonBlock className="h-64 w-full rounded-lg" />
          </div>
        ) :
        kind === "error" ?
        <LoadProblem what="this agent" /> :
        (
          <IllustratedEmpty
            illustration="magnifier"
            size={120}
            title="We can't find that agent"
            action={<Button variant="secondary">See your agents</Button>}
          >
            It may belong to another account, or the link is wrong.
          </IllustratedEmpty>
        )}
    </AppScreen>
  )
}

/** The agent's butterfly beside the title, as the edit page's top bar shows it. */
export function AgentIcon({ agent }: { readonly agent: ExampleAgent }) {
  return <AgentAvatar agentId={agent.id} size="md" />
}
