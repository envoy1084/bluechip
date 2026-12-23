// The approvals page's sections: the approval card, the list of them, a trade's status and what its rules decided.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { useRetry } from "../agents/useRetry.ts"
import { type ApprovalFlow, ApprovalRequest } from "./ApprovalRequest.tsx"
import { INTENT_STATUS, KEEL_PLAN, NIMBUS_BUY, RIDGE_SWITCH, waitingText } from "./examples.ts"

const FLOWS: ReadonlyArray<readonly [string, ApprovalFlow]> = [
  ["Waiting", "waiting"],
  ["Preparing", "preparing"],
  ["Declining", "declining"],
  ["Cancelled", "cancelled"],
  ["Changed", "failed"],
  ["No answer", "unknown"],
  ["Sending", "sending"],
  ["Filled", "filled"],
  ["Declined", "declined"]
]

export function ApprovalRequestSection() {
  return (
    <KitSection
      name="Approval request"
      purpose="An agent's trade waiting for your Face ID."
      source="@bluechip/ui/bluechip/outcome"
      usedIn={["intents", "agents", "assistant"]}
    >
      <StateSwitch
        states={[
          ...FLOWS.map(([label, flow]) => ({
            label,
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest key={flow} approval={NIMBUS_BUY} flow={flow} />
              </InContext>
            )
          })),
          {
            label: "A plan",
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest approval={KEEL_PLAN} />
              </InContext>
            )
          },
          {
            label: "A switch",
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest approval={RIDGE_SWITCH} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "Title from the agent: “Nimbus wants to buy $150.00 of Nvidia”.",
          "A plan of buys and sales names only its stocks: “Keel wants to trade Tesla, Apple and Nvidia”."
        ]}
      />
    </KitSection>
  )
}

type ListState = "loading" | "error" | "empty" | "waiting"

/** The approvals page's list in `state`; Try again loads it. */
function ApprovalsList({ initial }: { readonly initial: ListState }) {
  const [state, retry] = useRetry<ListState>(initial, "loading", "waiting")

  if (state === "loading") {
    return (
      <div aria-busy className="grid gap-3">
        <SkeletonBlock className="h-[228px] w-full rounded-lg" />
      </div>
    )
  }
  if (state === "error") return <LoadProblem what="your approvals" onRetry={retry} size="sm" />
  if (state === "empty") {
    return (
      <IllustratedEmpty illustration="passkey" size={120} variant="outline" compact title="All clear">
        When an agent's trade needs your approval, it shows up here.
      </IllustratedEmpty>
    )
  }
  return (
    <div className="grid gap-3">
      <p className="text-label text-g-600">{waitingText(2)}</p>
      <ul className="grid gap-3">
        {[NIMBUS_BUY, KEEL_PLAN].map((approval) => (
          <li key={approval.agentId}>
            <ApprovalRequest approval={approval} />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ApprovalsListSection() {
  return (
    <KitSection
      name="Approvals list"
      purpose="Every agent's trade waiting for your Face ID, newest first."
      source="@bluechip/ui/bluechip/illustrated-empty"
      usedIn={["intents"]}
    >
      <StateSwitch
        states={([
          ["With approvals", "waiting"],
          ["Loading", "loading"],
          ["Couldn't load", "error"],
          ["All clear", "empty"]
        ] as const).map(([label, state]) => ({
          label,
          render: () => (
            <InContext className="max-w-[640px]">
              <ApprovalsList key={state} initial={state} />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Copy"
        copy={[
          "The page's subtitle counts them once read: “2 trades wait for your approval”.",
          "A approves and D declines the newest."
        ]}
      />
    </KitSection>
  )
}

export function IntentStatusSection() {
  return (
    <KitSection
      name="Intent status"
      purpose="Where a trade stands, in one word."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["intents", "agents", "activity", "automations", "assistant"]}
    >
      <InContext className="flex flex-wrap gap-2">
        {INTENT_STATUS.map((status) => <StatusPill key={status.status} tone={status.tone}>{status.label}</StatusPill>)}
      </InContext>
      <UsageNote when="Copy" copy={["Not decided in time: “Timed out”."]} />
    </KitSection>
  )
}
