// The cards bluechip applies when you confirm them, no Face ID needed: an automation drafted from your words, pausing
// one, saving a template and keeping a memory (`ConfirmCards`, `AutomationCards` in the web).
import {
  ChatCard,
  ChatCardAnswer,
  ChatCardHeadline,
  ChatCardNote,
  type ChatCardStatus
} from "@bluechip/ui/bluechip/chat-card"
import { MemoryCard } from "@bluechip/ui/bluechip/memory-card"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { SaveTemplateCard } from "@bluechip/ui/bluechip/save-template-card"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { PICKER_RULES } from "./examples.ts"

const STATE = {
  pending: { label: "Waiting for you", tone: "waiting" },
  applied: { label: "Done", tone: "done" },
  dismissed: { label: "Dismissed", tone: "quiet" }
} as const

const SENTENCE = "When Nvidia falls 5% in a day, Nimbus buys $50 of it."

const SEE_IT = (
  <ButtonLink variant="secondary" render={<ExampleLink />}>
    See it<Icon name="arrow-right" size={16} />
  </ButtonLink>
)

/** A card you answer: confirming takes a moment, then it's applied; Not now leaves it as it was. */
function useAnswer(initial: ChatCardStatus) {
  const [status, setStatus] = useState<ChatCardStatus>(initial)
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null)
  const answer = (to: "confirm" | "dismiss") => {
    setBusy(to)
    setTimeout(() => {
      setBusy(null)
      setStatus(to === "confirm" ? "applied" : "dismissed")
    }, 700)
  }
  return { status, busy, confirm: () => answer("confirm"), dismiss: () => answer("dismiss") }
}

function AutomationCard({ initial }: { readonly initial: ChatCardStatus }) {
  const { status, busy, confirm, dismiss } = useAnswer(initial)
  const state = STATE[status]

  return (
    <ChatCard
      tag="New automation"
      icon="zap"
      state={state.label}
      tone={state.tone}
      footer={status === "pending" ?
        <ChatCardAnswer busy={busy} confirmLabel="Save automation" onConfirm={confirm} onDismiss={dismiss} /> :
        undefined}
    >
      {status === "applied" ?
        <Outcome tone="success" title="Buy the dip is on" description={SENTENCE} actions={SEE_IT} /> :
        (
          <>
            <ChatCardHeadline
              title="Buy the dip"
              detail={status === "dismissed" ? "You left it as it was. Nothing was saved." : undefined}
            />
            <p className="rounded-[12px] px-3 py-2.5 text-[14px] leading-snug text-g-800 surface-well">{SENTENCE}</p>
            <ChatCardNote icon="clock">At most once every 4 hours, up to 3 times, until 26 Dec 2026.</ChatCardNote>
            {status === "pending" ?
              (
                <ChatCardNote icon="shield">
                  Nothing runs until you save it. Every trade it makes still goes through its agent's rules.
                </ChatCardNote>
              ) :
              null}
          </>
        )}
    </ChatCard>
  )
}

function PauseAutomationCard() {
  const { status, busy, confirm, dismiss } = useAnswer("pending")
  const state = STATE[status]

  return (
    <ChatCard
      tag="Pause"
      icon="pause"
      state={state.label}
      tone={state.tone}
      footer={status === "pending" ?
        <ChatCardAnswer busy={busy} confirmLabel="Pause Buy the dip" onConfirm={confirm} onDismiss={dismiss} /> :
        undefined}
    >
      {status === "applied" ?
        (
          <Outcome
            tone="success"
            title="Buy the dip is paused"
            description="It won't run until you resume it."
            actions={SEE_IT}
          />
        ) :
        (
          <ChatCardHeadline
            title="Pause Buy the dip"
            detail={status === "dismissed" ?
              "You left it as it was." :
              "It stops running until you resume it. Nothing is sold."}
          />
        )}
    </ChatCard>
  )
}

function SaveTemplate() {
  const { status, busy, confirm, dismiss } = useAnswer("pending")
  return (
    <SaveTemplateCard
      name="Careful chip buyer"
      basedOn="the Stock picker template"
      can={PICKER_RULES.can}
      never={PICKER_RULES.never}
      status={status}
      busy={busy}
      onConfirm={confirm}
      onDismiss={dismiss}
      next={
        <ButtonLink variant="secondary" render={<ExampleLink />}>
          Start an agent<Icon name="arrow-right" size={16} />
        </ButtonLink>
      }
    />
  )
}

function Memory({ action }: { readonly action: "confirm" | "saved" | "forgotten" }) {
  const { status, busy, confirm, dismiss } = useAnswer(action === "confirm" ? "pending" : "applied")
  return (
    <MemoryCard
      kind="Rule"
      text="Never buy Tesla"
      note={action === "confirm" ? "You said you'd rather not own it, so I guessed you never want to." : null}
      action={action}
      status={status}
      busy={busy}
      onConfirm={confirm}
      onDismiss={dismiss}
      link={
        <ButtonLink variant="ghost" render={<ExampleLink />}>
          See what bluechip remembers
        </ButtonLink>
      }
    />
  )
}

export function ConfirmCardSections() {
  return (
    <KitSection
      name="Confirm cards"
      purpose="Changes bluechip makes once you confirm, no Face ID."
      source="@bluechip/ui/bluechip/chat-card"
      usedIn={["assistant"]}
    >
      <InContext frame="card" className="grid justify-items-center">
        <StateSwitch
          states={[
            { label: "New automation", render: () => <AutomationCard initial="pending" /> },
            { label: "Pause automation", render: () => <PauseAutomationCard /> },
            { label: "Save template", render: () => <SaveTemplate /> },
            { label: "Keep a memory?", render: () => <Memory action="confirm" /> },
            { label: "Remembered", render: () => <Memory action="saved" /> },
            { label: "Forgotten", render: () => <Memory action="forgotten" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="For changes without Face ID"
        props={[
          ["tag, icon", "What kind of card: New automation, Pause, Resume."],
          ["state, tone", "Waiting for you, Done or Dismissed."],
          ["footer", "ChatCardAnswer while it waits, nothing once answered."]
        ]}
        copy={["The action names the thing: Save automation, Pause Buy the dip.", "Not now leaves it as it was."]}
      />
    </KitSection>
  )
}
