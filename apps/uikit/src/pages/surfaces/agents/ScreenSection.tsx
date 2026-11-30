// The agents page's first section: the feature's screens whole, as the web app lays them out, each switched between
// its states, at a desktop's width and a phone's.
import type { AgentState } from "@bluechip/ui/bluechip/agent-status"
import { KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AgentDetailScreen, AgentPageProblem } from "./DetailScreen.tsx"
import { EditAgentScreen, type EditState } from "./EditScreen.tsx"
import { type ExampleAgent, FLOOR, HARBOR, KEEL, MONDAY, NIMBUS, RIDGE } from "./examples.ts"
import { AgentsListScreen, type ListState } from "./ListScreen.tsx"
import { PageAndPhone } from "./PageAndPhone.tsx"

const LIST_STATES: ReadonlyArray<readonly [string, ListState]> = [
  ["Loaded", "loaded"],
  ["Just removed one", "removed"],
  ["Loading", "loading"],
  ["No agents", "empty"],
  ["Nothing matches", "noMatch"],
  ["Didn't load", "error"]
]

const AGENT_STATES: ReadonlyArray<readonly [string, ExampleAgent, AgentState]> = [
  ["Active", NIMBUS, "active"],
  ["Needs your approval", KEEL, "needs-approval"],
  ["Paused", FLOOR, "paused"],
  ["Done for today", MONDAY, "stopped"],
  ["Ran out", RIDGE, "expired"],
  ["New rules on their way", NIMBUS, "sending"],
  ["Not locked yet", HARBOR, "unlocked"],
  ["Removed", NIMBUS, "removed"]
]

const EDIT_STATES: ReadonlyArray<readonly [string, EditState]> = [
  ["Rules", "rules"],
  ["Review", "review"],
  ["Locking", "locking"],
  ["Didn't land", "failed"],
  ["Can't change", "notChangeable"],
  ["Loading", "loading"],
  ["Didn't load", "error"]
]

export function ScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="The agents list, an agent's page with its six tabs, and the page that changes its rules, each in its states. The tabs switch in place here; in the app each is a route of its own."
      source="apps/web/src/features/agents/screens"
      usedIn={["agents"]}
    >
      <h3 className="text-label font-semibold text-g-600">Your agents</h3>
      <StateSwitch
        label="Agents list state"
        states={LIST_STATES.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <AgentsListScreen state={state} phone={phone} />} />
        }))}
      />
      <h3 className="pt-4 text-label font-semibold text-g-600">An agent</h3>
      <StateSwitch
        label="Agent page state"
        states={[
          ...AGENT_STATES.map(([label, agent, state]) => ({
            label,
            render: () => (
              <PageAndPhone render={(phone) => <AgentDetailScreen agent={agent} state={state} phone={phone} />} />
            )
          })),
          {
            label: "Loading",
            render: () => <PageAndPhone render={(phone) => <AgentPageProblem kind="loading" phone={phone} />} />
          },
          {
            label: "Didn't load",
            render: () => <PageAndPhone render={(phone) => <AgentPageProblem kind="error" phone={phone} />} />
          },
          {
            label: "Not found",
            render: () => <PageAndPhone render={(phone) => <AgentPageProblem kind="notFound" phone={phone} />} />
          }
        ]}
      />
      <h3 className="pt-4 text-label font-semibold text-g-600">Editing its rules</h3>
      <StateSwitch
        label="Edit page state"
        states={EDIT_STATES.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <EditAgentScreen state={state} phone={phone} />} />
        }))}
      />
      <UsageNote
        when="The agent pages read top to bottom in the order of what matters now: what needs saying first (an alert), who the agent is and Pause, then its tabs. Only an active agent's rules can change; a draft has no tabs, only the rules it will lock."
        copy={[
          "Every state has its words from one map: the pill, the dot and the card's line say the same thing.",
          "Removing says what stays: your stocks and cash, and its history.",
          "Money that didn't move is said plainly: “Nothing was sold. Your stocks are where they were.”"
        ]}
      />
    </KitSection>
  )
}
