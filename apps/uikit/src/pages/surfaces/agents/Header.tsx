// An agent's page head (`features/agents/components/detail/`): its alerts, its header with Pause or Resume and
// Remove, and the confirm that asks before removing it.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import type { ExampleAgent } from "./examples.ts"

/**
 * Who the agent is and what it's doing (when done for today, until when; when paused, that it won't trade), with Pause
 * or Resume in one place and Remove. Only an agent that may trade now can be paused.
 */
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
      <div className="grid min-w-0 flex-[1_1_260px] gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="truncate text-[22px] font-semibold tracking-[-0.025em]">{agent.name}</h2>
          <AgentStatus state={shown} />
        </div>
        <span className="text-label-sm text-g-500">
          {removed ? "Stock picker template, created 24 Aug" : agent.summary}
        </span>
        {agent.promise === null || removed ? null : <span className="text-[13.5px] text-g-700">{agent.promise}</span>}
        {shown === "stopped" ?
          (
            <span className="text-label-sm text-g-600">
              It used all of today's $250 budget, so it waits until 01:00, midnight UTC.
            </span>
          ) :
          null}
        {paused
          ? <span className="text-label-sm text-g-600">It won't trade until you resume it. Nothing was sold.</span>
          : null}
      </div>
      {removed ? null : (
        <div className="flex flex-wrap items-center gap-2">
          {trading ?
            (
              <Button variant={paused ? "primary" : "secondary"} size="sm" loading={busy} onClick={toggle}>
                <Icon name={paused ? "play" : "pause"} size={14} />
                {paused ? "Resume" : "Pause"}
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
  switch (state) {
    case "removed":
      return (
        <Alert>
          <AlertTitle>{agent.name} was removed</AlertTitle>
          <AlertDescription>
            It can never trade again. This page keeps its history, read only. Your stocks and cash stayed in your
            account.
          </AlertDescription>
        </Alert>
      )
    case "unlocked":
      return (
        <Alert variant="warning" icon="unlock">
          <AlertTitle>{agent.name} isn't locked yet</AlertTitle>
          <AlertDescription>
            It can't trade until you lock its rules with Face ID. Nothing has been sent to Base.
          </AlertDescription>
          <AlertAction>
            <Button size="sm">
              <Icon name="face-id" size={14} />Lock with Face ID
            </Button>
          </AlertAction>
        </Alert>
      )
    case "sending":
      return (
        <Alert icon="clock">
          <AlertTitle>New rules on their way</AlertTitle>
          <AlertDescription>
            The change is on its way to Base. Its current rules stay in force until it lands.
          </AlertDescription>
        </Alert>
      )
    case "expired":
      return (
        <Alert variant="warning" icon="hourglass">
          <AlertTitle>Its rules ran out on 10 Aug</AlertTitle>
          <AlertDescription>
            {agent.name} stopped trading. Renew it with Face ID to keep it running with the same rules.
          </AlertDescription>
          <AlertAction>
            <Button size="sm">
              <Icon name="face-id" size={14} />Renew
            </Button>
          </AlertAction>
        </Alert>
      )
    case "needs-approval":
      return (
        <Alert variant="info" icon="hand">
          <AlertTitle>1 trade waits for your approval</AlertTitle>
          <AlertDescription>
            It's over what this agent may do alone, so it sends nothing until you approve or decline with Face ID.
          </AlertDescription>
          <AlertAction>
            <Button size="sm">Review</Button>
          </AlertAction>
        </Alert>
      )
    case "active":
      return (
        <Alert variant="success">
          <AlertTitle>{agent.name}'s new rules are locked</AlertTitle>
          <AlertDescription>They apply to its next trade.</AlertDescription>
          <AlertAction>
            <Button variant="ghost" size="sm">Done</Button>
          </AlertAction>
        </Alert>
      )
    case "paused":
    case "stopped":
      return null
  }
}

/** Asks before removing an agent for good; the answer it starts on is "Keep agent". */
export function RemoveConfirm({ agent, draft = false, failed = false, onKeep }: {
  readonly agent: ExampleAgent
  readonly draft?: boolean
  readonly failed?: boolean
  readonly onKeep?: () => void
}) {
  const [signing, setSigning] = useState(false)

  return (
    <section className="grid gap-2.5 rounded-lg bg-[linear-gradient(180deg,#fff,var(--color-loss-wash))] p-[18px] shadow-[inset_0_0_0_1px_var(--color-loss-line)]">
      <b className="text-[15px] font-semibold">Remove {agent.name}?</b>
      <p className="text-[13.5px] text-g-700">
        {draft ?
          "It was never locked, so it never traded. Nothing changes in your account." :
          "It stops right away and can never trade again, and its automations are deleted with it. Your stocks and cash stay in your account; nothing is sold. Its history stays here."}
      </p>
      {failed ?
        <p role="alert" className="text-label text-loss">You cancelled Face ID. Nothing was sent.</p> :
        null}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={signing} onClick={onKeep}>Keep agent</Button>
        <Button
          variant="danger"
          size="sm"
          disabled={signing}
          aria-busy={signing || undefined}
          onClick={() => {
            setSigning(true)
            setTimeout(() => setSigning(false), 1400)
          }}
        >
          {signing ? <Spinner size={14} /> : <Icon name={draft ? "trash" : "face-id"} size={14} />}
          <TextMorph>{signing ? "Waiting for Face ID…" : "Remove agent"}</TextMorph>
        </Button>
      </div>
    </section>
  )
}
