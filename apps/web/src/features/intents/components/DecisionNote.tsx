import type { Decision } from "@bluechip/domain/intents/Intent"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Link } from "@tanstack/react-router"
import { useNow } from "../../../hooks/useNow.ts"
import { decisionNote } from "../../../lib/decisionNote.ts"
import { DecisionLine } from "./DecisionLine.tsx"

/**
 * What the pipeline decided, with room to say it: a wait says why and when it tries again (and where to change your
 * gas setting when that's what holds it), a plan's limit says the limit and when it resets; anything else is its
 * decision line.
 */
export function DecisionNote({ decision }: Readonly<{ decision: Decision }>) {
  const now = useNow(60_000)
  const note = decisionNote(decision, now)

  switch (note._tag) {
    case "Waiting":
      return (
        <WaitingNote
          reason={note.reason}
          retryAt={note.retryAt}
          {...(note.detail === undefined ? {} : { detail: note.detail })}
          {...(note.fix === null ? {} : {
            action: (
              <ButtonLink variant="secondary" size="sm" render={<Link to="/settings" />}>
                Change your gas setting
              </ButtonLink>
            )
          })}
        />
      )
    case "Limited":
      return (
        <LimitNotice
          title={note.title}
          {...(note.resetsAt === undefined ? {} : { resetsAt: note.resetsAt })}
          {...(note.lift === undefined ? {} : { lift: note.lift })}
          action={
            <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/plan" />}>
              See your plan
            </ButtonLink>
          }
        >
          {note.text}
        </LimitNotice>
      )
    case "Line":
      return <DecisionLine decision={decision} />
  }
}
