// The chat's agent cards: an agent drafted from your words, locked with Face ID (`DraftAgentCard` in the web), and a
// change, renewal or removal signed in place (`PolicyChangeCard`).
import { AgentDraftCard } from "@bluechip/ui/bluechip/agent-draft-card"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { PolicyChangeCard, type PolicyRuleChange } from "@bluechip/ui/bluechip/policy-change-card"
import { WorstCaseCard } from "@bluechip/ui/bluechip/worst-case-card"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { faceId } from "../account-frames/faceId.ts"
import { NIMBUS, PICKER_RULES } from "./examples.ts"

const WORST_CASE = "On its worst day Nimbus could spend $250 in 5 trades of up to $100, all of it in Nvidia and Apple."

const OPEN_AGENT = (
  <ButtonLink variant="secondary" render={<ExampleLink />}>
    Open agent<Icon name="arrow-right" size={16} />
  </ButtonLink>
)

const DRAFT_AUTOMATIONS = [
  { name: "Buy the dip", sentence: "When Nvidia falls 5% in a day, buy $50 of it.", kept: true },
  { name: "Weekly top-up", sentence: "Every Monday at 10:00, buy $25 of Apple.", kept: false }
] as const

/** The automations a drafted agent comes with, each kept or left out by its switch (`DraftAutomations`). */
function DraftAutomations() {
  const [kept, setKept] = useState<ReadonlyArray<boolean>>(DRAFT_AUTOMATIONS.map((automation) => automation.kept))

  return (
    <div className="grid gap-1.5 rounded-[12px] px-3.5 py-3 surface-well">
      <span className="text-[13px] font-semibold text-g-700">
        It comes with these automations. They start once it's live.
      </span>
      <ul aria-label="Its automations" className="grid gap-2">
        {DRAFT_AUTOMATIONS.map((automation, index) => (
          <li
            key={automation.name}
            className={`flex items-start gap-3 text-[13.5px] ${kept[index] === true ? "text-g-800" : "text-g-500"}`}
          >
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="font-medium">
                <span className={kept[index] === true ? undefined : "line-through decoration-g-400"}>
                  {automation.name}
                </span>
                {kept[index] === true ? null : <span className="ml-1.5 text-label-sm font-normal">Left out</span>}
              </span>
              <span className="text-label-sm text-g-500">{automation.sentence}</span>
            </span>
            <Switch
              checked={kept[index] === true}
              aria-label={`Keep: ${automation.name}`}
              onCheckedChange={(on) => setKept(kept.map((each, at) => at === index ? on : each))}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function DraftAgent({ landed = false }: { readonly landed?: boolean }) {
  return (
    <AgentDraftCard
      tag={landed ? "New agent" : "Draft agent"}
      agentId={NIMBUS.id}
      name={NIMBUS.name}
      detail="Runs for 90 days once locked. Pause it any time."
      can={PICKER_RULES.can}
      never={PICKER_RULES.never}
      worstCase={<WorstCaseCard tone="quiet">{WORST_CASE}</WorstCaseCard>}
      state={landed ? "Active" : "Draft"}
      tone={landed ? "done" : "waiting"}
      automations={landed ? undefined : <DraftAutomations />}
      footer={landed ? OPEN_AGENT : (
        <>
          <ButtonLink variant="ghost" render={<ExampleLink />}>Customize</ButtonLink>
          <PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Lock with Face ID</PasskeyButton>
        </>
      )}
    >
      {landed ?
        (
          <Outcome
            tone="success"
            title="Nimbus is live"
            description="Its rules are locked onchain. It trades inside them from now on."
          />
        ) :
        undefined}
    </AgentDraftCard>
  )
}

const CHANGES: ReadonlyArray<PolicyRuleChange> = [
  {
    title: "Trade size",
    change: "looser",
    fields: [{ label: "Largest trade", before: "$100", after: "$150" }]
  },
  {
    title: "Stocks and direction",
    change: "tighter",
    fields: [{ label: "Stocks", before: "NVDA, AAPL", after: "NVDA" }]
  },
  { title: "Cash reserve", change: "added", fields: [{ label: "Keep in cash", before: null, after: "$200" }] }
]

export function AgentCardSections() {
  return (
    <>
      <KitSection
        name="Agent draft card"
        purpose="An agent drafted from chat: what it can and never does, the most it could do on its worst day, the automations its template comes with, Customize to change it in the new-agent flow, and Face ID to lock it."
        source="@bluechip/ui/bluechip/agent-draft-card"
        usedIn={["assistant", "landing"]}
      >
        <InContext frame="card" className="grid justify-items-center">
          <StateSwitch
            states={[
              { label: "Draft", render: () => <DraftAgent /> },
              { label: "Locked", render: () => <DraftAgent landed /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="When the assistant drafts an agent. Nothing is onchain until Lock with Face ID; Customize opens the new-agent flow on the draft."
          props={[
            ["can, never", "Its rules in words, from its policies."],
            ["worstCase", "A quiet WorstCaseCard: the most it could spend on its worst day."],
            ["automations", "The template's automations, each kept or left out by its switch."],
            ["state, tone", "Draft and waiting, then the agent's state once it's live."],
            ["children", "An Outcome once it lands, in place of the rules."]
          ]}
          copy={["Never lines start with what it never does: Never send money out of your account."]}
        />
      </KitSection>

      <KitSection
        name="Policy change card"
        purpose="A change, renewal or removal of an agent, signed with Face ID in the conversation: each rule's change (tighter, looser, added, removed), a warning when it gives the agent more room, and its rules as they'll be locked."
        source="@bluechip/ui/bluechip/policy-change-card"
        usedIn={["assistant"]}
      >
        <InContext frame="card" className="grid justify-items-center">
          <StateSwitch
            states={[
              {
                label: "Change",
                render: () => (
                  <PolicyChangeCard
                    action="update"
                    agentId={NIMBUS.id}
                    name={NIMBUS.name}
                    note="Its new rules are locked onchain once you approve."
                    changes={CHANGES}
                    looser
                    can={["Buy and sell Nvidia", "Trade up to $150 at a time"]}
                    never={["Send money out of your account"]}
                    state="Waiting for Face ID"
                    footer={
                      <PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Approve with Face ID</PasskeyButton>
                    }
                  />
                )
              },
              {
                label: "Renew",
                render: () => (
                  <PolicyChangeCard
                    action="renew"
                    agentId={NIMBUS.id}
                    name={NIMBUS.name}
                    note="Nimbus ran out. Renewing locks the same rules with a new key for 90 more days."
                    can={PICKER_RULES.can}
                    never={PICKER_RULES.never}
                    state="Waiting for Face ID"
                    footer={<PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Renew with Face ID</PasskeyButton>}
                  />
                )
              },
              {
                label: "Remove",
                render: () => (
                  <PolicyChangeCard
                    action="remove"
                    agentId={NIMBUS.id}
                    name={NIMBUS.name}
                    note="It stops for good. Your stocks and cash stay in your account."
                    state="Waiting for Face ID"
                    footer={<PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Remove with Face ID</PasskeyButton>}
                  />
                )
              },
              {
                label: "Done",
                render: () => (
                  <PolicyChangeCard
                    action="update"
                    agentId={NIMBUS.id}
                    name={NIMBUS.name}
                    note="Nothing to approve here now."
                    state="Active"
                    tone="done"
                    footer={OPEN_AGENT}
                  >
                    <Outcome
                      tone="success"
                      title="Nimbus's new rules are in force"
                      description="Base took the change. It trades inside them from now on."
                    />
                  </PolicyChangeCard>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="For any change to an agent's onchain rules asked in chat. A draft's removal needs no Face ID, so its card only says it happened."
          props={[
            ["action", "update, renew or remove: the tag, icon and button follow it."],
            ["changes", "Each rule that moved, with its fields before and after."],
            ["looser", "Warns that the change gives the agent more room."],
            ["footer", "The Face ID button while it waits, Open agent once it's done."]
          ]}
          copy={["The note says what approving does: Its new rules are locked onchain once you approve."]}
        />
      </KitSection>
    </>
  )
}
