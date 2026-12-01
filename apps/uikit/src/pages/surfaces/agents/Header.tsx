// An agent's page head (`features/agents/components/detail/`): its alerts, its header with Pause or Resume and
// Remove, and the confirm that asks before removing it.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import type { ExampleAgent } from "./examples.ts"
import { faceId } from "./faceId.ts"

/** Who the agent is and what it's doing, with Pause or Resume in one place and Remove. */
export function AgentHeader({ agent, state, onRemove }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  readonly onRemove?: () => void
}) {
  const [paused, setPaused] = useState(state === "paused")
  const [busy, setBusy] = useState(false)
  const shown: AgentState = paused ? "paused" : state === "paused" ? "active" : state
  const removed = state === "removed"
  const trading = state === "active" || state === "stopped" || state === "needs-approval" || state === "paused"
  const removable = state === "unlocked" || trading || state === "expired"

  const toggle = () => {
    setBusy(true)
    setTimeout(() => {
      setPaused((now) => !now)
      setBusy(false)
    }, 700)
  }

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-lg bg-white p-5 shadow-e2">
      <AgentAvatar
        agentId={agent.id}
        size="xl"
        status={AGENT_STATES[shown].dot}
        removed={removed}
        className="self-start"
      />
      <div className="grid min-w-0 flex-[1_1_220px] gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="truncate text-[22px] font-semibold tracking-[-0.025em]">{agent.name}</h2>
          <AgentStatus state={shown} />
        </div>
        <span className="text-label-sm text-g-500">{agent.summary}</span>
        {shown === "stopped" ?
          <span className="text-label-sm text-g-600">It used today's budget. It starts again at 01:00.</span> :
          null}
        {paused ? <span className="text-label-sm text-g-600">It won't trade until you resume it.</span> : null}
      </div>
      {removed ? null : (
        <div className="flex flex-wrap items-center gap-2">
          {trading ?
            (
              <Button variant={paused ? "primary" : "secondary"} size="sm" loading={busy} onClick={toggle}>
                <Icon name={paused ? "play" : "pause"} size={14} />
                <TextMorph>{paused ? "Resume" : "Pause"}</TextMorph>
              </Button>
            ) :
            null}
          {removable ?
            (
              <Button
                variant="ghost"
                size="sm"
                className="text-loss hover:bg-loss-wash hover:text-loss"
                onClick={onRemove}
              >
                <Icon name="trash" size={14} />Remove
              </Button>
            ) :
            null}
        </div>
      )}
    </section>
  )
}

/** What needs saying about the agent before anything else, by its state. */
export function AgentAlerts({ agent, state }: { readonly agent: ExampleAgent; readonly state: AgentState }) {
  const [dismissed, setDismissed] = useState(false)

  switch (state) {
    case "removed":
      return (
        <Alert>
          <AlertTitle>{agent.name} was removed</AlertTitle>
          <AlertDescription>It can never trade again. Your stocks and cash stay yours.</AlertDescription>
        </Alert>
      )
    case "unlocked":
      return (
        <Alert variant="warning" icon="unlock">
          <AlertTitle>{agent.name} isn't locked yet</AlertTitle>
          <AlertDescription>It can't trade until you lock its rules.</AlertDescription>
          <AlertAction>
            <PasskeyButton size="sm" doneLabel="Locked" onAuthenticate={faceId}>Lock with Face ID</PasskeyButton>
          </AlertAction>
        </Alert>
      )
    case "sending":
      return (
        <Alert icon="clock">
          <AlertTitle>New rules on their way</AlertTitle>
          <AlertDescription>Its current rules apply until the change lands.</AlertDescription>
        </Alert>
      )
    case "expired":
      return (
        <Alert variant="warning" icon="hourglass">
          <AlertTitle>Its rules ran out on 10 Aug</AlertTitle>
          <AlertDescription>Renew it to keep trading with the same rules.</AlertDescription>
          <AlertAction>
            <PasskeyButton size="sm" doneLabel="Renewed" onAuthenticate={faceId}>Renew</PasskeyButton>
          </AlertAction>
        </Alert>
      )
    case "needs-approval":
      return (
        <Alert variant="info" icon="hand">
          <AlertTitle>1 trade waits for your approval</AlertTitle>
          <AlertDescription>It's over what this agent may trade at once.</AlertDescription>
          <AlertAction>
            <Button size="sm">Review</Button>
          </AlertAction>
        </Alert>
      )
    case "active":
      return dismissed ? null : (
        <Alert variant="success">
          <AlertTitle>{agent.name}'s new rules are locked</AlertTitle>
          <AlertDescription>They apply to its next trade.</AlertDescription>
          <AlertAction>
            <Button variant="ghost" size="sm" onClick={() => setDismissed(true)}>Done</Button>
          </AlertAction>
        </Alert>
      )
    case "paused":
    case "stopped":
      return null
  }
}

/** Asks before removing an agent for good, starting on Keep agent; a locked agent's removal is signed. */
export function RemoveConfirm({ agent, draft = false, onKeep, onRemoved }: {
  readonly agent: ExampleAgent
  readonly draft?: boolean
  readonly onKeep?: () => void
  readonly onRemoved?: () => void
}) {
  return (
    <section className="grid gap-2.5 rounded-lg bg-[linear-gradient(180deg,#fff,var(--color-loss-wash))] p-[18px] shadow-[inset_0_0_0_1px_var(--color-loss-line)]">
      <b className="text-[15px] font-semibold">Remove {agent.name}?</b>
      <p className="text-[13.5px] text-g-700">
        {draft ?
          "It never traded, so nothing changes in your account." :
          "It stops now and its automations are deleted. Your stocks and cash stay, and nothing is sold."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={onKeep}>Keep agent</Button>
        {draft ?
          (
            <Button variant="danger" size="sm" onClick={onRemoved}>
              <Icon name="trash" size={14} />Remove agent
            </Button>
          ) :
          (
            <PasskeyButton
              variant="danger"
              size="sm"
              doneLabel="Removed"
              resetAfter={600}
              onAuthenticate={() =>
                faceId().then(() => {
                  setTimeout(() => onRemoved?.(), 600)
                })}
            >
              Remove agent
            </PasskeyButton>
          )}
      </div>
    </section>
  )
}
