// The reason an admin gives for a change or a look: required, and checked by the domain's `AdminReason` on what was
// typed, trimmed, so the console and the server agree on what will do.
import { AdminReason } from "@bluechip/domain/api/AdminApi"
import * as Schema from "effect/Schema"

const TypedReason = Schema.toStandardSchemaV1(Schema.Trim.pipe(Schema.decodeTo(AdminReason)))

const MISSING = { change: "Say why you're making this change.", look: "Say why you're looking." } as const

/** What's wrong with the reason for a change or a look, or `null` when it will do. */
export const reasonProblem = (reason: string, what: "change" | "look"): string | null => {
  if (reason.trim() === "") return MISSING[what]
  const checked = TypedReason["~standard"].validate(reason)
  // A schema with no asynchronous checks answers at once.
  if (checked instanceof Promise) return null
  return checked.issues?.[0]?.message ?? null
}
