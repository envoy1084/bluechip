// The agents page's sections for who an agent is: its card in each layout, its status, and its page's header.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AgentCard, type AgentControlAction } from "@bluechip/ui/bluechip/agent-card"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import type { ChatCardStatus } from "@bluechip/ui/bluechip/chat-card"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AgentListCard } from "./AgentListCard.tsx"
import { type ExampleAgent, FLOOR, HARBOR, KEEL, MONDAY, NIMBUS, RIDGE } from "./examples.ts"
import { AgentAlerts, AgentHeader, RemoveConfirm } from "./Header.tsx"

const NIMBUS_CARD = {
  id: NIMBUS.id,
  name: NIMBUS.name,
  description: "Buys and sells a few stocks you pick",
  state: "active",
  limits: {
    stocks: NIMBUS.stocks,
    mode: "buy-and-sell",
    dailySpend: 250,
    maxPerTrade: 100,
    maxInOneStock: 30,
    cashReserve: 10,
    weeklyLoss: 50
  },
  spentToday: 140,
  lockedUntil: "22 Feb"
} as const

/** Pausing from chat, confirmed in place. */
function PauseFromChat({ action }: { readonly action: AgentControlAction }) {
  const [status, setStatus] = useState<ChatCardStatus>("pending")
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null)

  const answer = (choice: "confirm" | "dismiss") => {
    setBusy(choice)
    setTimeout(() => {
      setBusy(null)
      setStatus(choice === "confirm" ? "applied" : "dismissed")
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
      purpose="One agent, in the layout its place needs."
      source="@bluechip/ui/bluechip/agent-card"
      usedIn={["agents", "assistant"]}
    >
      <StateSwitch
        label="Layout"
        states={[
          {
            label: "In the list",
            render: () => (
              <InContext className="grid max-w-[420px] gap-3">
                <AgentListCard agent={NIMBUS} />
                <AgentListCard agent={RIDGE} />
              </InContext>
            )
          },
          {
            label: "Glance",
            render: () => (
              <InContext className="grid max-w-[420px] gap-3">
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
                  footer={<span className="text-label-sm text-g-500">Locked with Face ID until 21 Feb</span>}
                />
                <AgentGlance tone="well" stocks={[]} stats={[{ label: "A day", value: "$250" }]} rules={[]} />
              </InContext>
            )
          },
          {
            label: "Full",
            render: () => (
              <InContext className="max-w-[460px]">
                <AgentCard agent={NIMBUS_CARD} lastAction="Bought $60 of Apple at 15:20" />
              </InContext>
            )
          },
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
            label: "Loading",
            render: () => (
              <InContext className="grid max-w-[460px] gap-3">
                <AgentCard state="loading" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Layouts"
        props={[
          ["layout", "list (default), glance, or control."],
          ["state", "loading draws a list or glance card in shimmer."],
          ["stats", "Glance: its three numbers."],
          ["action", "Control: pause, resume or pauseAll."]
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

const HEADERS: ReadonlyArray<readonly [string, ExampleAgent, AgentState]> = [
  ["Active", NIMBUS, "active"],
  ["Needs approval", KEEL, "needs-approval"],
  ["Paused", FLOOR, "paused"],
  ["Done for today", MONDAY, "stopped"],
  ["Ran out", RIDGE, "expired"],
  ["Not locked", HARBOR, "unlocked"],
  ["Removed", NIMBUS, "removed"]
]

/** The head of an agent's page: Remove opens the confirm, which removes it for real. */
function HeaderDemo({ agent, state: initial }: { readonly agent: ExampleAgent; readonly state: AgentState }) {
  const [confirming, setConfirming] = useState(false)
  const [removed, setRemoved] = useState(false)
  const state = removed ? "removed" : initial

  return (
    <InContext className="grid gap-4">
      <AgentAlerts agent={agent} state={state} />
      <AgentHeader key={state} agent={agent} state={state} onRemove={() => setConfirming(true)} />
      {confirming && !removed ?
        (
          <RemoveConfirm
            agent={agent}
            draft={state === "unlocked"}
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
        states={HEADERS.map(([label, agent, state]) => ({
          label,
          render: () => <HeaderDemo agent={agent} state={state} />
        }))}
      />
      <UsageNote
        when="Copy"
        copy={[
          "Removing says what stays: “Your stocks and cash stay, and nothing is sold.”",
          "Keep agent comes first; a locked agent's removal takes Face ID."
        ]}
      />
    </KitSection>
  )
}
