// An override as the form holds it, checked into the change `setOverride` takes: the value in the entitlement's own
// shape, until the end of a day in the admin's time (or until removed), and the reason it won't go without.
import type { EntitlementKey, EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import * as DateTime from "effect/DateTime"
import { reasonProblem } from "./adminReason.ts"
import { valueInput } from "./entitlementText.ts"

/** What the form holds: the entitlement, its value as typed, the last day (`YYYY-MM-DD`, or empty) and the reason. */
export interface OverrideDraft {
  readonly key: EntitlementKey
  readonly value: string
  readonly until: string
  readonly reason: string
}

/** The change to send, or what's wrong with each field. */
export type OverrideCheck =
  | {
    readonly _tag: "Ready"
    readonly change: {
      readonly key: EntitlementKey
      readonly value: EntitlementValue
      readonly until: DateTime.Utc | null
      readonly reason: string
    }
  }
  | {
    readonly _tag: "Invalid"
    readonly problems: {
      readonly value?: string
      readonly until?: string
      readonly reason?: string
    }
  }

type Parsed = { readonly _tag: "Value"; readonly value: EntitlementValue } | {
  readonly _tag: "Problem"
  readonly problem: string
}

const parsed = (value: EntitlementValue): Parsed => ({ _tag: "Value", value })
const problem = (text: string): Parsed => ({ _tag: "Problem", problem: text })

const parseValue = (draft: OverrideDraft): Parsed => {
  const typed = draft.value.trim()
  const input = valueInput(draft.key)
  switch (input._tag) {
    case "Flag":
      return typed === "on" ? parsed(true) : typed === "off" ? parsed(false) : problem("Choose on or off.")
    case "List": {
      const items = typed.split(",").map((item) => item.trim()).filter((item) => item !== "")
      return items.length === 0 ? problem("Name at least one, separated by commas.") : parsed(items)
    }
    case "Name":
      return typed === "" ? problem("Name it.") : parsed(typed)
    case "Number": {
      const number = Number(typed)
      if (typed === "" || !Number.isFinite(number)) return problem(`Enter a number of ${input.unit}.`)
      if (number < 0) return problem("Enter 0 or more.")
      if (!input.decimals && !Number.isInteger(number)) return problem(`Enter whole ${input.unit}.`)
      return parsed(input.unit === "minutes" ? number * 60 : number)
    }
  }
}

// The start of the day after `day`, in the viewer's zone: an override until 31 Dec lasts all of that day.
const endOf = (day: string): DateTime.Utc => {
  const date = new Date(`${day}T00:00:00`)
  date.setDate(date.getDate() + 1)
  return DateTime.fromDateUnsafe(date)
}

/** The draft checked against `today` (`YYYY-MM-DD`, the viewer's): the change, or every field's problem. */
export const checkOverride = (draft: OverrideDraft, today: string): OverrideCheck => {
  const value = parseValue(draft)
  const untilProblem = draft.until !== "" && draft.until < today ? "Pick today or a later day." : null
  const reason = reasonProblem(draft.reason, "change")

  const problems = {
    ...(value._tag === "Problem" ? { value: value.problem } : {}),
    ...(untilProblem === null ? {} : { until: untilProblem }),
    ...(reason === null ? {} : { reason })
  }
  if (value._tag === "Problem" || Object.keys(problems).length > 0) return { _tag: "Invalid", problems }

  return {
    _tag: "Ready",
    change: {
      key: draft.key,
      value: value.value,
      until: draft.until === "" ? null : endOf(draft.until),
      reason: draft.reason.trim()
    }
  }
}
