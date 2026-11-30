// The agent builder's sections for its review and the lock: the worst case, the lock's facts, the template's
// automations, the Face ID button, and how the lock ends.
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { faceId } from "../agents/frame.tsx"
import { LockStep } from "./LockStep.tsx"
import { Facts, TemplateAutomations, WorstCase } from "./ReviewStep.tsx"

export function WorstCaseSection() {
  return (
    <KitSection
      name="Worst-case card"
      purpose="The most the agent could do on its worst day, from its policies: what it could spend, how big a trade, how many trades, only in which stocks, and that it can never move money out."
      source="@bluechip/ui/bluechip/worst-case-card"
      usedIn={["agents"]}
    >
      <InContext className="max-w-[420px]">
        <WorstCase />
      </InContext>
      <UsageNote when="Beside the review, above how long it runs. An agent that only sells says it never buys." />
    </KitSection>
  )
}

export function LockFactsSection() {
  return (
    <KitSection
      name="Lock facts"
      purpose="How long the agent runs, when it asks you, and that you can pause it, as an order preview's rows."
      source="@bluechip/ui/bluechip/order-preview"
      usedIn={["agents", "stocks"]}
    >
      <InContext className="max-w-[420px]">
        <Facts />
      </InContext>
      <UsageNote
        when="Under the worst-case card on the review."
        copy={["“90 days, until 28 Feb”, “Before trades over $100”, “Pause it any time, instantly”."]}
      />
    </KitSection>
  )
}

export function TemplateAutomationsSection() {
  return (
    <KitSection
      name="Template automations"
      purpose="The automations the agent's template comes with: each in a sentence, kept with its switch, changed in the editor in a sheet. Nothing is saved here; they start once the agent is live."
      source="@bluechip/ui/bluechip/policy-row"
      usedIn={["agents", "automations"]}
    >
      <InContext className="max-w-[620px]">
        <TemplateAutomations />
      </InContext>
      <UsageNote when="On the review, under the agent's name." />
    </KitSection>
  )
}

export function LockButtonSection() {
  return (
    <KitSection
      name="Lock with Face ID"
      purpose="The one button for locking an agent's rules: its wait covers Face ID and sending, then it says Sent."
      source="@bluechip/ui/bluechip/passkey-button"
      usedIn={["agents", "approvals", "settings"]}
    >
      <StateSwitch
        states={[
          {
            label: "Ready",
            render: () => (
              <InContext>
                <PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Lock these rules with Face ID</PasskeyButton>
              </InContext>
            )
          },
          {
            label: "Not ready",
            render: () => (
              <InContext>
                <PasskeyButton disabled doneLabel="Sent" onAuthenticate={faceId}>
                  Lock these rules with Face ID
                </PasskeyButton>
              </InContext>
            )
          },
          {
            label: "Lock again",
            render: () => (
              <InContext>
                <PasskeyButton size="lg" doneLabel="Sent" onAuthenticate={faceId} className="w-full max-w-[340px]">
                  Lock again with Face ID
                </PasskeyButton>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="At the review's foot, right of Back to rules; disabled until bluechip has checked the rules and the name is set."
        copy={["The label names the method: “Lock these rules with Face ID”."]}
      />
    </KitSection>
  )
}

export function LockOutcomeSection() {
  return (
    <KitSection
      name="Lock outcome"
      purpose="After Face ID: Base takes a couple of seconds, then the agent is live with its butterfly assembling and what it can do now, or the lock didn't land and Face ID locks the saved draft again."
      source="@bluechip/ui/bluechip/outcome + motion/butterfly-assemble"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Locking",
            render: () => (
              <InContext>
                <LockStep landing="sending" />
              </InContext>
            )
          },
          {
            label: "Live",
            render: () => (
              <InContext>
                <LockStep landing="landed" />
              </InContext>
            )
          },
          {
            label: "Live, no cash",
            render: () => (
              <InContext>
                <LockStep landing="landedNoCash" />
              </InContext>
            )
          },
          {
            label: "Didn't land",
            render: () => (
              <InContext>
                <LockStep landing="failed" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="The end of the new agent flow, without a step of its own. Without cash it has nothing to trade with, so Add cash comes first." />
    </KitSection>
  )
}
