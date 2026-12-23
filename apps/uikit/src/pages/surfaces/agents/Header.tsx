// An agent's page head (`features/agents/components/detail/AgentHeader.tsx`, `AgentAlerts.tsx`, `RemoveConfirm.tsx`,
// `RenewButton.tsx`): its alerts, its header with Pause or Resume and Remove, and the confirm before removing it.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import type { ExampleAgent } from "./examples.ts"
import { faceId } from "./faceId.ts"

/** A button signed with Face ID: its icon, then "Waiting for Face ID…" while the prompt is up. */
function SignButton({ label, variant = "primary", onSigned }: {
  readonly label: string
  readonly variant?: "primary" | "secondary"
  readonly onSigned?: () => void
}) {
  const [signing, setSigning] = useState(false)

  const sign = () => {
    setSigning(true)
    void faceId().then(() => {
      setSigning(false)
      onSigned?.()
    })
  }

  return (
    <Button size="sm" variant={variant} disabled={signing} aria-busy={signing || undefined} onClick={sign}>
      {signing ? <Spinner size={14} /> : <Icon name="face-id" size={14} />}
      <TextMorph>{signing ? "Waiting for Face ID…" : label}</TextMorph>
    </Button>
  )
}

/** Renews the agent's session with Face ID. */
export function RenewButton({ variant = "secondary" }: { readonly variant?: "primary" | "secondary" }) {
  return (
    <span className="inline-grid justify-items-end gap-1">
      <SignButton label="Renew" variant={variant} />
    </span>
  )
}

/** Who the agent is and what it's doing, with Pause or Resume in one place and Remove. */
export function AgentHeader({ agent, state, updating = false, pauseFails = false, onRemove }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  /** A change or renewal is on its way: it still trades on its current rules, so it can be paused. */
  readonly updating?: boolean
  /** Pausing fails, to show what it says. */
  readonly pauseFails?: boolean
  readonly onRemove?: () => void
}) {
  const [paused, setPaused] = useState(state === "paused")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const shown: AgentState = paused ? "paused" : state === "paused" ? "active" : state
  const removed = state === "removed"
  const trading = shown === "active" || shown === "stopped" || shown === "needs-approval" ||
    (shown === "sending" && updating)
  const removable = state === "unlocked" || state === "active" || state === "stopped" ||
    state === "needs-approval" || state === "paused" || state === "expired"

  const toggle = () => {
    setBusy(true)
    setFailed(false)
    setTimeout(() => {
      setBusy(false)
      if (pauseFails) setFailed(true)
      else setPaused((now) => !now)
    }, 700)
  }

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-lg bg-white p-5 shadow-e2">
      <AgentAvatar
        seed={agent.id}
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
        {agent.summary === undefined || removed ?
          null :
          <span className="text-[13.5px] text-g-700">{agent.summary}</span>}
        {shown === "stopped" ?
          (
            <span className="text-label-sm text-g-600">
              Used today's $250 budget. Starts again at 01:00, midnight UTC.
            </span>
          ) :
          null}
        {paused ?
          <span className="text-label-sm text-g-600">It won't trade until you resume it. Nothing was sold.</span> :
          null}
        {failed ?
          (
            <p role="alert" className="text-label text-loss">
              We couldn't {paused ? "resume" : "pause"} it just now. Try again.
            </p>
          ) :
          null}
      </div>
      {removed ? null : (
        <div className="flex flex-wrap items-center gap-2">
          {paused || trading ?
            (
              <Button
                variant={paused ? "primary" : "secondary"}
                size="sm"
                loading={busy}
                focusableWhenDisabled
                onClick={toggle}
              >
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

/** A change on its way to Base, or what just landed, said over the header. */
export type AgentNews = "locking" | "renewing" | "changing" | "removing" | "live" | "changed" | "renewed"

const SENDING: Readonly<
  Record<"locking" | "renewing" | "changing" | "removing", (name: string) => readonly [string, string]>
> = {
  locking: (name) => [`Locking ${name}`, "Its rules are on their way to Base. It can trade once they land."],
  renewing: (name) => [
    `Renewing ${name}`,
    "Its new session is on its way to Base, with the same rules for another 90 days."
  ],
  changing: () => [
    "New rules on their way",
    "The change is on its way to Base. Its current rules stay in force until it lands."
  ],
  removing: (
    name
  ) => [`Removing ${name}`, "The removal is on its way to Base. Once it lands, it can never trade again."]
}

const MOMENTS: Readonly<Record<"live" | "changed" | "renewed", (name: string) => readonly [string, string]>> = {
  live: (name) => [`${name} is live`, "It trades inside its rules from now on."],
  changed: (name) => [`${name}'s new rules are locked`, "They apply to its next trade."],
  renewed: (name) => [`${name} is renewed`, "Same rules, locked until 22 Feb."]
}

/** What just landed, said once until you dismiss it. */
function MomentAlert({ title, description }: { readonly title: string; readonly description: string }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  return (
    <Alert variant="success" className="animate-pop-in">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
      <AlertAction>
        <Button variant="ghost" size="sm" onClick={() => setDismissed(true)}>Done</Button>
      </AlertAction>
    </Alert>
  )
}

/** What needs saying about the agent before anything else, by its state and what's on its way. */
export function AgentAlerts({ agent, state, news }: {
  readonly agent: ExampleAgent
  readonly state: AgentState
  readonly news?: AgentNews
}) {
  if (state === "removed") {
    return (
      <Alert>
        <AlertTitle>{agent.name} was removed</AlertTitle>
        <AlertDescription>
          It can never trade again. This page keeps its history, read only. Your stocks and cash stayed in your account.
        </AlertDescription>
      </Alert>
    )
  }
  if (state === "unlocked") {
    return (
      <Alert variant="warning" icon="unlock">
        <AlertTitle>{agent.name} isn't locked yet</AlertTitle>
        <AlertDescription>
          It can't trade until you lock its rules with Face ID. Nothing has been sent to Base.
        </AlertDescription>
        <AlertAction>
          <SignButton label="Lock with Face ID" />
        </AlertAction>
      </Alert>
    )
  }

  const sending = news === "locking" || news === "renewing" || news === "changing" || news === "removing" ?
    SENDING[news](agent.name) :
    null
  const moment = news === "live" || news === "changed" || news === "renewed" ? MOMENTS[news](agent.name) : null

  return (
    <>
      {moment === null ? null : <MomentAlert title={moment[0]} description={moment[1]} />}
      {sending === null ? null : (
        <Alert icon="clock">
          <AlertTitle>{sending[0]}</AlertTitle>
          <AlertDescription>{sending[1]}</AlertDescription>
        </Alert>
      )}
      {state === "expired" ?
        (
          <Alert variant="warning" icon="hourglass">
            <AlertTitle>Its rules ran out on 10 Aug</AlertTitle>
            <AlertDescription>
              {agent.name} stopped trading. Renew it with Face ID to keep it running with the same rules.
            </AlertDescription>
            <AlertAction>
              <RenewButton variant="primary" />
            </AlertAction>
          </Alert>
        ) :
        null}
      {state === "needs-approval" ?
        (
          <Alert variant="info" icon="hand">
            <AlertTitle>1 trade waits for your approval</AlertTitle>
            <AlertDescription>
              It's over what this agent may do alone, so it sends nothing until you approve or decline with Face ID.
            </AlertDescription>
            <AlertAction>
              <Button size="sm">Review</Button>
            </AlertAction>
          </Alert>
        ) :
        null}
    </>
  )
}

/** Asks before removing an agent for good, starting on Keep agent; a locked agent's removal is signed. */
export function RemoveConfirm({ agent, draft = false, fails = false, onKeep, onRemoved }: {
  readonly agent: ExampleAgent
  readonly draft?: boolean
  /** Face ID is closed, to show what it says. */
  readonly fails?: boolean
  readonly onKeep?: () => void
  readonly onRemoved?: () => void
}) {
  const [step, setStep] = useState<"asking" | "preparing" | "signing" | "failed">("asking")
  const busy = step === "preparing" || step === "signing"

  const remove = () => {
    setStep("preparing")
    if (draft) {
      setTimeout(() => onRemoved?.(), 700)
      return
    }
    setTimeout(() => setStep("signing"), 500)
    setTimeout(() => fails ? setStep("failed") : onRemoved?.(), 1700)
  }

  return (
    <section className="grid gap-2.5 rounded-lg bg-[linear-gradient(180deg,#fff,var(--color-loss-wash))] p-[18px] shadow-[inset_0_0_0_1px_var(--color-loss-line)]">
      <b className="text-[15px] font-semibold">Remove {agent.name}?</b>
      <p className="text-[13.5px] text-g-700">
        {draft ?
          "It was never locked, so it never traded. Nothing changes in your account." :
          "It stops right away and can never trade again, and its automations are deleted with it. Your stocks and cash stay in your account; nothing is sold. Its history stays here."}
      </p>
      {step === "failed" ?
        <p role="alert" className="text-label text-loss">You cancelled Face ID. Nothing changed.</p> :
        null}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={onKeep}>Keep agent</Button>
        <Button variant="danger" size="sm" disabled={busy} aria-busy={busy || undefined} onClick={remove}>
          {busy ? <Spinner size={14} /> : <Icon name={draft ? "trash" : "face-id"} size={14} />}
          <TextMorph>
            {step === "preparing" ? "Removing…" : step === "signing" ? "Waiting for Face ID…" : "Remove agent"}
          </TextMorph>
        </Button>
      </div>
    </section>
  )
}
