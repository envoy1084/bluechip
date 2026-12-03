// How a trade's decision shows where it has room: a wait as a `WaitingNote` (why, and when it tries again), a plan's
// limit as a `LimitNotice` (the limit, when it resets and the plan that allows more), anything else as its decision line.
import type { Decision } from "@bluechip/domain/intents/Intent"
import type { WaitingReason } from "@bluechip/ui/bluechip/waiting-note"
import { liftText, LIMIT_TITLES, limitedReason, limitResetText } from "./limitWords.ts"
import { localTimeZone } from "./localTime.ts"
import { waitNote } from "./waitWords.ts"

export type DecisionNote =
  | {
    readonly _tag: "Waiting"
    readonly reason: WaitingReason
    readonly detail?: string
    readonly retryAt: string
    /** Where to fix it, when a setting can: your gas setting, for gas that won't be sponsored or paid. */
    readonly fix: "gasSetting" | null
  }
  | {
    readonly _tag: "Limited"
    readonly title: string
    readonly text: string
    readonly resetsAt?: string
    /** The plan that allows more. */
    readonly lift?: string
  }
  | { readonly _tag: "Line" }

/** The note `decision` calls for, in the viewer's time. */
export const decisionNote = (decision: Decision, now: Date, timeZone = localTimeZone()): DecisionNote => {
  switch (decision._tag) {
    case "Wait":
      return {
        _tag: "Waiting",
        ...waitNote(decision.reason, decision.until, now, timeZone),
        fix: decision.reason === "sponsoredGas" ? "gasSetting" : null
      }
    case "Limited": {
      const resetsAt = limitResetText(decision, timeZone)
      // The notice says when it resets on its own line.
      const text = limitedReason({ ...decision, resetsAt: null }, timeZone)
      const lift = liftText(decision)
      return {
        _tag: "Limited",
        title: LIMIT_TITLES[decision.key],
        text,
        ...(resetsAt === undefined ? {} : { resetsAt }),
        ...(lift === undefined ? {} : { lift })
      }
    }
    default:
      return { _tag: "Line" }
  }
}
