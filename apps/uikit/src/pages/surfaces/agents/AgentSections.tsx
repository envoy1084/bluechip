// The agents page's sections for who an agent is: its rules at a glance and its card in chat, its status, and its
// page's header.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AgentCard, type AgentControlAction } from "@bluechip/ui/bluechip/agent-card"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import type { ChatCardStatus } from "@bluechip/ui/bluechip/chat-card"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { type ExampleAgent, FLOOR, HARBOR, KEEL, MONDAY, NIMBUS, RIDGE } from "./examples.ts"
import { AgentAlerts, AgentHeader, type AgentNews, RemoveConfirm, RenewButton } from "./Header.tsx"

/** Where an agent's lock stands under its rules on its page, and what it offers there. */
const GLANCES: ReadonlyArray<readonly [string, string, "edit" | "renew" | null]> = [
  ["Its rules", "Locked with Face ID until 22 Feb", "edit"],
  ["Ran out", "Ran out on 10 Aug. Renew it to keep these rules", "renew"],
  ["Not locked yet", "Not locked yet", null],
  ["Removed", "Removed, so these rules no longer apply", null]
]

/** Pausing from chat, confirmed in place; `fails` shows what a pause that didn't go says. */
function PauseFromChat({ action, fails = false }: { readonly action: AgentControlAction; readonly fails?: boolean }) {
  const [status, setStatus] = useState<ChatCardStatus>("pending")
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const answer = (choice: "confirm" | "dismiss") => {
    setBusy(choice)
    setProblem(null)
    setTimeout(() => {
      setBusy(null)
      if (fails && choice === "confirm") setProblem("We couldn't pause it just now. Try again.")
      else setStatus(choice === "confirm" ? "applied" : "dismissed")
    }, 700)
  }

  return (
    <div className="grid gap-2">
      <AgentCard
        layout="control"
        action={action}
        agentName={action === "pauseAll" ? null : NIMBUS.name}
        status={status}
        busy={busy}
        problem={problem}
        onConfirm={() => answer("confirm")}
        onDismiss={() => answer("dismiss")}
      />
      {status === "pending" ? null : (
        <button
          type="button"
          className="justify-self-start text-label-sm font-semibold text-blue"
          onClick={() => setStatus("pending")}
        >
          Ask again
        </button>
      )}
    </div>
  )
}

export function AgentCardSection() {
  return (
    <KitSection
      name="Agent card"
      purpose="An agent's rules at a glance, and pausing it from chat."
      source="@bluechip/ui/bluechip/agent-card"
      usedIn={["agents", "assistant"]}
    >
      <StateSwitch
        states={[
          ...GLANCES.map(([label, lockedLine, action]) => ({
            label,
            render: () => (
              <InContext className="max-w-[460px]">
                <AgentGlance
                  stocks={NIMBUS.stocks}
                  direction="Buys and sells"
                  stats={[{ label: "A day", value: "$250" }, { label: "At once", value: "$100" }, {
                    label: "Trades a day",
                    value: "12"
                  }]}
                  rules={[
                    { kind: "can", text: "Trade through Aerodrome" },
                    { kind: "never", text: "Never trade more than 1% away from Chainlink's price" },
                    { kind: "never", text: "Never lose more than $35 to prices in a week" }
                  ]}
                  footer={
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <span className="inline-flex items-center gap-1.5 text-label-sm text-g-500">
                        <Icon name="lock" size={13} />
                        {lockedLine}
                      </span>
                      {action === "edit" ?
                        (
                          <span className="flex flex-wrap items-start gap-2">
                            <RenewButton />
                            <Button variant="secondary" size="sm">
                              <Icon name="edit" size={14} />Edit rules
                            </Button>
                          </span>
                        ) :
                        action === "renew" ?
                        <RenewButton variant="primary" /> :
                        null}
                    </div>
                  }
                />
              </InContext>
            )
          })),
          {
            label: "Pause from chat",
            render: () => (
              <InContext className="max-w-[460px]">
                <PauseFromChat action="pause" />
              </InContext>
            )
          },
          {
            label: "Pause every agent",
            render: () => (
              <InContext className="max-w-[460px]">
                <PauseFromChat action="pauseAll" />
              </InContext>
            )
          },
          {
            label: "Pause didn't go",
            render: () => (
              <InContext className="max-w-[460px]">
                <PauseFromChat action="pause" fails />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Layouts"
        props={[
          ["Glance", "AgentGlance: its stocks, three numbers and its rules, with where its lock stands under them."],
          ["layout", "control: pause, resume or pauseAll, confirmed in chat."]
        ]}
        copy={["Pausing never sells: say “Nothing is sold.”"]}
      />
    </KitSection>
  )
}

export function AgentStatusSection() {
  return (
    <KitSection
      name="Agent status"
      purpose="One word for what an agent is doing."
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
                  seed="agt_nimbus"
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
        when="Props"
        props={[
          ["state", "active, paused, needs-approval, stopped, expired, removed, unlocked, sending."],
          ["AgentAvatar status", "The dot in the same state's color."]
        ]}
        copy={["Done for today, not “limit reached”. Ran out, not “expired”."]}
      />
    </KitSection>
  )
}

/** Each header state: its label, agent, state, and what's on its way or just landed. */
const HEADERS: ReadonlyArray<readonly [string, ExampleAgent, AgentState, AgentNews?]> = [
  ["Active", NIMBUS, "active"],
  ["Just live", NIMBUS, "active", "live"],
  ["New rules locked", NIMBUS, "active", "changed"],
  ["Renewed", NIMBUS, "active", "renewed"],
  ["Needs approval", KEEL, "needs-approval"],
  ["Paused", FLOOR, "paused"],
  ["Done for today", MONDAY, "stopped"],
  ["Ran out", RIDGE, "expired"],
  ["Not locked", HARBOR, "unlocked"],
  ["Locking", HARBOR, "sending", "locking"],
  ["Changing", NIMBUS, "sending", "changing"],
  ["Renewing", NIMBUS, "sending", "renewing"],
  ["Removing", NIMBUS, "sending", "removing"],
  ["Removed", NIMBUS, "removed"]
]

/** The head of an agent's page: Remove opens the confirm, which removes it for real. */
function HeaderDemo({ agent, state: initial, news, fails = false }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  readonly news?: AgentNews | undefined
  readonly fails?: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const [removed, setRemoved] = useState(false)
  const state = removed ? "removed" : initial

  return (
    <InContext className="grid gap-4">
      <AgentAlerts agent={agent} state={state} {...(news === undefined || removed ? {} : { news })} />
      <AgentHeader
        key={state}
        agent={agent}
        state={state}
        updating={news === "changing" || news === "renewing"}
        pauseFails={fails}
        onRemove={() => setConfirming(true)}
      />
      {confirming && !removed ?
        (
          <RemoveConfirm
            agent={agent}
            draft={state === "unlocked"}
            fails={fails}
            onKeep={() => setConfirming(false)}
            onRemoved={() => setRemoved(true)}
          />
        ) :
        null}
    </InContext>
  )
}

export function AgentHeaderSection() {
  return (
    <KitSection
      name="Agent header"
      purpose="What needs saying first, who it is, and Pause."
      source="@bluechip/ui/components/alert"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          ...HEADERS.map(([label, agent, state, news]) => ({
            label,
            render: () => <HeaderDemo agent={agent} state={state} news={news} />
          })),
          { label: "Pause or removal fails", render: () => <HeaderDemo agent={NIMBUS} state="active" fails /> }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "Removing says what stays: “Your stocks and cash stay in your account; nothing is sold.”",
          "Keep agent comes first; a locked agent's removal takes Face ID.",
          "Paused is said in the header, beside its Resume, never as an alert."
        ]}
      />
    </KitSection>
  )
}
