// The agents page's sections for who an agent is and what it's doing: its status, avatar, list card and toolbar,
// header, alerts, the remove confirm, and its page's tabs.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { TabsLink, TabsNav } from "@bluechip/ui/components/tabs"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AGENTS, FLOOR, HARBOR, KEEL, MONDAY, NIMBUS, RIDGE } from "./examples.ts"
import { AgentAlerts, AgentHeader, RemoveConfirm } from "./Header.tsx"
import { AgentListCard, AgentListToolbar } from "./ListScreen.tsx"

export function AgentStatusSection() {
  return (
    <KitSection
      name="Agent status"
      purpose="One word for what an agent is doing, the same pill on its card, its page and in chat; its avatar's dot is the same state's color, and the icon lets it read without color."
      source="@bluechip/ui/bluechip/agent-status"
      usedIn={["agents", "home", "automations", "assistant"]}
    >
      <StateSwitch
        label="Agent state"
        states={(Object.keys(AGENT_STATES) as Array<AgentState>).map((state) => ({
          label: AGENT_STATES[state].label,
          render: () => (
            <InContext>
              <div className="mx-auto flex w-full max-w-[440px] items-center gap-3.5 rounded-lg bg-white p-4 shadow-e2">
                <AgentAvatar
                  agentId="agt_nimbus"
                  size="lg"
                  status={AGENT_STATES[state].dot}
                  removed={state === "removed"}
                />
                <div className="grid min-w-0 flex-1 gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-body-sm font-semibold">Nimbus</b>
                    <AgentStatus state={state} />
                  </span>
                  <span className="text-label text-g-500">{AGENT_STATES[state].description}</span>
                </div>
              </div>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Wherever an agent is named with its state. The app reads the state once from the agent, its usage and its approvals, so the pill, the dot and the card's line never disagree."
        props={[["state", "One of active, paused, needs-approval, stopped, expired, removed, unlocked, sending."]]}
        copy={["Done for today, not “limit reached”; Ran out, not “expired”."]}
      />
    </KitSection>
  )
}

export function AgentAvatarSection() {
  return (
    <KitSection
      name="Agent avatar"
      purpose="Each agent's own butterfly, drawn from its id, on a raised tile; a dot says its state, and a removed agent's fades."
      source="@bluechip/ui/bluechip/agent-avatar"
      usedIn={["agents", "automations", "approvals", "activity", "assistant"]}
    >
      <InContext className="flex flex-wrap items-end gap-5">
        <AgentAvatar agentId="agt_nimbus" size="sm" />
        <AgentAvatar agentId="agt_nimbus" size="md" status="active" />
        <AgentAvatar agentId="agt_keel" size="lg" status="waiting" />
        <AgentAvatar agentId="agt_floor" size="xl" status="paused" />
        <AgentAvatar agentId="agt_ridge" size="xl" status="idle" removed />
      </InContext>
      <UsageNote
        when="Beside an agent's name: small in chips and selects, medium on list cards, large on approvals, extra large on its page's header."
        props={[["agentId", "Draws its butterfly."], ["status", "The dot: active, waiting, paused, stopped, idle."], [
          "removed",
          "Fades it."
        ]]}
      />
    </KitSection>
  )
}

export function AgentListCardSection() {
  return (
    <KitSection
      name="Agent list card"
      purpose="One agent in the list, compact: its name and state, how it trades and which stocks (three, then a count), and the one thing worth knowing now. One that ran out offers Renew."
      source="@bluechip/ui/bluechip/agent-status + ticker-chip"
      usedIn={["agents"]}
    >
      <StateSwitch
        label="Agent"
        states={AGENTS.map((agent) => ({
          label: AGENT_STATES[agent.state].label,
          render: () => (
            <InContext className="grid max-w-[420px]">
              <AgentListCard agent={agent} />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="The agents list, three across on a wide page. The app draws today's budget as a meter beside its words (usage-meter, shown on its own page); the kit shows the words."
        copy={["“$140 of $250 today”, “1 trade waits for your approval”, “Won't trade until you resume it”."]}
      />
    </KitSection>
  )
}

export function AgentListToolbarSection() {
  return (
    <KitSection
      name="Agent list toolbar"
      purpose="Which agents to show and in what order: a filter by state with its counts, a search by name or stock, and the sort. It shows once there are two agents to choose between."
      source="@bluechip/ui/components/tabs + input-group + select"
      usedIn={["agents"]}
    >
      <InContext>
        <AgentListToolbar />
      </InContext>
      <UsageNote when="Above the agent cards. A filter that shows none is left out unless it's the one chosen; a search that finds nothing says so with Show all agents." />
    </KitSection>
  )
}

export function AgentHeaderSection() {
  return (
    <KitSection
      name="Agent header"
      purpose="Who the agent is and what it's doing, with Pause or Resume in one place and Remove. Done for today says until when; paused says it won't trade."
      source="@bluechip/ui/bluechip/agent-avatar + agent-status"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Active",
            render: () => (
              <InContext>
                <AgentHeader agent={NIMBUS} state="active" />
              </InContext>
            )
          },
          {
            label: "Paused",
            render: () => (
              <InContext>
                <AgentHeader agent={FLOOR} state="paused" />
              </InContext>
            )
          },
          {
            label: "Done for today",
            render: () => (
              <InContext>
                <AgentHeader agent={MONDAY} state="stopped" />
              </InContext>
            )
          },
          {
            label: "Ran out",
            render: () => (
              <InContext>
                <AgentHeader agent={RIDGE} state="expired" />
              </InContext>
            )
          },
          {
            label: "Removed",
            render: () => (
              <InContext>
                <AgentHeader agent={NIMBUS} state="removed" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="At the top of an agent's page, under its alerts. Pause and Resume are one button, so pressing it keeps focus and the header doesn't move."
        copy={["Paused: “It won't trade until you resume it. Nothing was sold.”"]}
      />
    </KitSection>
  )
}

const ALERTS: ReadonlyArray<readonly [string, AgentState, typeof NIMBUS]> = [
  ["Moment", "active", NIMBUS],
  ["Approvals waiting", "needs-approval", KEEL],
  ["Not locked yet", "unlocked", HARBOR],
  ["On its way", "sending", NIMBUS],
  ["Ran out", "expired", RIDGE],
  ["Removed", "removed", NIMBUS]
]

export function AgentAlertsSection() {
  return (
    <KitSection
      name="Agent alerts"
      purpose="What needs saying about the agent before anything else: what just landed, trades waiting for you, not locked, a change on its way, its session ended, or removed."
      source="@bluechip/ui/components/alert"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={ALERTS.map(([label, state, agent]) => ({
          label,
          render: () => (
            <InContext>
              <AgentAlerts agent={agent} state={state} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="Above the header. Each names the one action it needs (Review, Lock with Face ID, Renew) or Done for a moment said once." />
    </KitSection>
  )
}

export function RemoveConfirmSection() {
  return (
    <KitSection
      name="Remove confirm"
      purpose="Asks before removing an agent for good, under its header, starting on Keep agent. A draft is removed without Face ID; a locked agent's removal is signed."
      source="@bluechip/ui/components/button"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Locked agent",
            render: () => (
              <InContext>
                <RemoveConfirm agent={NIMBUS} />
              </InContext>
            )
          },
          {
            label: "Draft",
            render: () => (
              <InContext>
                <RemoveConfirm agent={HARBOR} draft />
              </InContext>
            )
          },
          {
            label: "Face ID cancelled",
            render: () => (
              <InContext>
                <RemoveConfirm agent={NIMBUS} failed />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="After Remove on an agent's page. Escape keeps the agent, as it closes a dialog, except while Face ID is on its way."
        copy={["Say what stays: the stocks, the cash and its history; say that its automations go with it."]}
      />
    </KitSection>
  )
}

const TABS = ["Overview", "Automations", "Journal", "Results", "Usage", "History"]

export function AgentTabsSection() {
  const [current, setCurrent] = useState("Overview")
  return (
    <KitSection
      name="Agent tabs"
      purpose="An agent's pages as segmented link tabs: each is a route of its own, so the address says which one is open."
      source="@bluechip/ui/components/tabs"
      usedIn={["agents"]}
    >
      <InContext>
        <TabsNav aria-label="Nimbus's pages">
          {TABS.map((tab) => (
            <TabsLink
              key={tab}
              href={`#${tab.toLowerCase()}`}
              aria-current={tab === current ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault()
                setCurrent(tab)
              }}
            >
              {tab}
            </TabsLink>
          ))}
        </TabsNav>
      </InContext>
      <UsageNote when="Pages of one thing that each have their own address (TabsNav and TabsLink with the router's link). For views of one page, use Tabs." />
    </KitSection>
  )
}
