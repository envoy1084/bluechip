// How a run skipped before its conditions shows on its timeline: the plan's limit as a `LimitNotice` (the limit, and
// when it resets), a switch in bluechip's own words with the reason it gave; anything else by its sentence.
import type { AutomationRun } from "@bluechip/domain/automations/Run"
import { limitNotice } from "../../../lib/limitWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"

export type RunSkipNote =
  | {
    readonly _tag: "Limited"
    readonly title: string
    readonly text: string
    readonly resetsAt?: string
    readonly lift?: string
  }
  | { readonly _tag: "Switched"; readonly text: string }
  | { readonly _tag: "Sentence" }

/** The note `run`'s skip calls for, in the viewer's time. */
export const runSkipNote = (run: Pick<AutomationRun, "skip">, timeZone = localTimeZone()): RunSkipNote => {
  switch (run.skip?._tag) {
    case "Limited":
      return { _tag: "Limited", ...limitNotice(run.skip, timeZone) }
    case "Switched": {
      const reason = run.skip.reason?.trim() ?? ""
      const said = reason === "" ? "" : ` ${reason.replace(/([^.!?])$/u, "$1.")}`
      return { _tag: "Switched", text: `bluechip had paused automations, so it didn't run.${said}` }
    }
    default:
      return { _tag: "Sentence" }
  }
}
