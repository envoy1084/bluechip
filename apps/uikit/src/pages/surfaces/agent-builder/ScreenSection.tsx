// The agent builder's first section: the new agent page whole, as the web app lays it out, switched between every
// step and its states, at a desktop's width and a phone's.
import { KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { PageAndPhone } from "../agents/PageAndPhone.tsx"
import { type FlowState, NewAgentScreen } from "./NewAgentScreen.tsx"

const STATES: ReadonlyArray<readonly [string, FlowState]> = [
  ["Start", { step: "template", saved: "loaded" }],
  ["Saved templates loading", { step: "template", saved: "loading" }],
  ["Saved templates didn't load", { step: "template", saved: "error" }],
  ["Rules", { step: "rules", tried: false }],
  ["Rules to fix", { step: "rules", tried: true }],
  ["Review", { step: "review", problem: "none" }],
  ["No name", { step: "review", problem: "name" }],
  ["Can't lock yet", { step: "review", problem: "rules" }],
  ["Not checked", { step: "review", problem: "checkFailed" }],
  ["Face ID cancelled", { step: "review", problem: "faceId" }],
  ["Locking", { step: "lock", landing: "sending" }],
  ["Live", { step: "lock", landing: "landed" }],
  ["Live, no cash", { step: "lock", landing: "landedNoCash" }],
  ["Didn't land", { step: "lock", landing: "failed" }],
  ["Loading", { step: "loading" }],
  ["Didn't load", { step: "error" }]
]

export function ScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Making an agent, one decision at a time: a starting point, its rules (folded to what they do, opened to change them), then a review and Face ID. Nothing is saved until that Face ID; then the page follows the lock to Base until the agent is live."
      source="apps/web/src/features/agents/screens/NewAgentScreen.tsx"
      usedIn={["agents"]}
    >
      <StateSwitch
        label="New agent state"
        states={STATES.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <NewAgentScreen state={state} phone={phone} />} />
        }))}
      />
      <UsageNote
        when="Every step sits at the same width so the steps stay put; back is always on the left and the way on on the right. A draft the assistant made opens at its rules, prefilled."
        copy={[
          "The first step asks one question: “What should your agent do?”",
          "What's missing is said once you try to go on, not while you're still choosing."
        ]}
      />
    </KitSection>
  )
}
