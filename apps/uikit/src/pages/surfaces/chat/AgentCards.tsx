// The chat's agent cards: an agent drafted from your words, locked with Face ID (`DraftAgentCard` in the web), and a
// change, renewal or removal signed in place (`PolicyChangeCard`).
import { AgentCard } from "@bluechip/ui/bluechip/agent-card"
import { AgentDraftCard } from "@bluechip/ui/bluechip/agent-draft-card"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import type { ChatCardStatus } from "@bluechip/ui/bluechip/chat-card"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { PolicyChangeCard, type PolicyRuleChange } from "@bluechip/ui/bluechip/policy-change-card"
import { WorstCaseCard } from "@bluechip/ui/bluechip/worst-case-card"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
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

const GLANCE = (
  <AgentGlance
    tone="well"
    stocks={["NVDA", "AAPL"]}
    direction="Buys and sells"
    stats={[{ label: "A day", value: "$250" }, { label: "At once", value: "$100" }, {
      label: "Trades a day",
      value: "5"
    }]}
    rules={[
      { kind: "can", text: "Trade through Aerodrome" },
      { kind: "never", text: "Never trade more than 1% away from Chainlink's price" },
      { kind: "never", text: "Never put over 30% of your money in one stock" }
    ]}
  />
)

/** A drafted agent; Lock with Face ID turns it into the live agent. */
function DraftAgent() {
  const [landed, setLanded] = useState(false)
  const lock = async () => {
    await faceId()
    setLanded(true)
  }

  return (
    <AgentDraftCard
      tag={landed ? "New agent" : "Draft agent"}
      agentId={NIMBUS.id}
      name={NIMBUS.name}
      detail="Runs for 90 days once locked. Pause it any time."
      can={PICKER_RULES.can}
      never={PICKER_RULES.never}
      glance={GLANCE}
      worstCase={<WorstCaseCard tone="quiet">{WORST_CASE}</WorstCaseCard>}
      state={landed ? "Active" : "Draft"}
      tone={landed ? "done" : "waiting"}
      automations={landed ? undefined : <DraftAutomations />}
      footer={landed ? OPEN_AGENT : (
        <>
          <ButtonLink variant="ghost" render={<ExampleLink />}>Customize</ButtonLink>
          <PasskeyButton doneLabel="Sent" onAuthenticate={lock}>Lock with Face ID</PasskeyButton>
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
    title: "Most at once",
    change: "looser",
    fields: [{ label: "Most at once", before: "$100", after: "$150" }]
  },
  {
    title: "Stocks and direction",
    change: "tighter",
    fields: [{ label: "Stocks", before: "NVDA, AAPL", after: "NVDA" }]
  },
  { title: "Cash reserve", change: "added", fields: [{ label: "Keep in cash", before: null, after: "$200" }] }
]

/** A change to an agent's rules; approving it with Face ID puts the new rules in force. */
function PolicyChange({ action }: { readonly action: "update" | "renew" | "remove" }) {
  const [done, setDone] = useState(false)
  const approve = async () => {
    await faceId()
    setDone(true)
  }
  const button = { update: "Approve with Face ID", renew: "Renew with Face ID", remove: "Remove with Face ID" }[action]
  const outcome = {
    update: ["Nimbus's new rules are in force", "It trades inside them from now on."],
    renew: ["Nimbus runs for 90 more days", "Same rules, new key."],
    remove: ["Nimbus is removed", "Your stocks and cash stay in your account."]
  }[action]

  return (
    <PolicyChangeCard
      action={action}
      agentId={NIMBUS.id}
      name={NIMBUS.name}
      note={done ?
        "Nothing to approve here now." :
        action === "update" ?
        "Its new rules are locked onchain once you approve." :
        action === "renew" ?
        "Nimbus ran out. Renewing locks the same rules with a new key for 90 more days." :
        "It stops for good. Your stocks and cash stay in your account."}
      {...(action === "update" ? { changes: CHANGES, looser: true } : {})}
      {...(action === "remove" ? {} : { glance: GLANCE, can: PICKER_RULES.can, never: PICKER_RULES.never })}
      state={done ? (action === "remove" ? "Removed" : "Active") : "Waiting for Face ID"}
      tone={done ? "done" : "waiting"}
      footer={done ? OPEN_AGENT : <PasskeyButton doneLabel="Sent" onAuthenticate={approve}>{button}</PasskeyButton>}
    >
      {done ? <Outcome tone="success" title={outcome[0]} description={outcome[1]} /> : undefined}
    </PolicyChangeCard>
  )
}

/** Pausing an agent (or removing a draft) from chat: confirm and it's done in place. */
function AgentControlCard({ action }: { readonly action: "pause" | "remove" }) {
  const [status, setStatus] = useState<ChatCardStatus>("pending")
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null)
  const answer = (to: "confirm" | "dismiss") => {
    setBusy(to)
    setTimeout(() => {
      setBusy(null)
      setStatus(to === "confirm" ? "applied" : "dismissed")
    }, 700)
  }

  return (
    <div className="grid gap-3">
      <AgentCard
        layout="control"
        action={action}
        agentName={NIMBUS.name}
        status={status}
        busy={busy}
        onConfirm={() => answer("confirm")}
        onDismiss={() => answer("dismiss")}
      />
      {status === "pending" ?
        null :
        (
          <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setStatus("pending")}>
            <Icon name="refresh" size={14} />Ask again
          </Button>
        )}
    </div>
  )
}

export function AgentCardSections() {
  return (
    <KitSection
      name="Agent cards"
      purpose="Making, changing and pausing an agent from chat."
      source="@bluechip/ui/bluechip/agent-card"
      usedIn={["assistant", "landing"]}
    >
      <InContext frame="card" className="grid justify-items-center">
        <StateSwitch
          states={[
            { label: "Draft", render: () => <DraftAgent /> },
            { label: "Change", render: () => <PolicyChange action="update" /> },
            { label: "Renew", render: () => <PolicyChange action="renew" /> },
            { label: "Remove", render: () => <PolicyChange action="remove" /> },
            { label: "Pause", render: () => <AgentControlCard action="pause" /> },
            { label: "Remove a draft", render: () => <AgentControlCard action="remove" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="When chat makes or changes an agent"
        props={[
          ["glance", "AgentCard layout=\"glance\": its stocks, direction and numbers."],
          ["changes, looser", "Each rule that moved; looser warns it gets more room."],
          ["layout=\"control\"", "Pause, resume or remove a draft, confirmed in place without Face ID."]
        ]}
        copy={["Never lines start with what it never does: Never send money out of your account."]}
      />
    </KitSection>
  )
}
