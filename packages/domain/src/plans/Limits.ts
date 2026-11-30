/**
 * A limit in words, from `LimitReached`'s fields: what was used, of what, and when it frees up. The caller says the
 * reset time in the reader's own zone ("01:00", "1 December").
 *
 * @since 0.0.0
 */
import type { LimitReached } from "../Errors.ts"
import { entitlementOf } from "./Entitlements.ts"

/**
 * `limit` as a sentence. A meter: "You've used your 50 automation runs today; they reset at 01:00." A count: "You
 * have 3 agents, the most your plan allows." The least time between an automation's runs: "Your plan runs an
 * automation at most every 15 minutes."
 *
 * **Example** (A daily meter)
 *
 * ```ts import.meta.vitest
 * import { limitSentence } from "@bluechip/domain/plans/Limits"
 *
 * limitSentence({ key: "automations.runsPerDay", limit: 50, used: 50, resetsAt: null }, "01:00")
 * // => "You've used your 50 automation runs today; they reset at 01:00."
 * ```
 *
 * @stability unstable
 * @category formatting
 * @since 0.0.0
 */
export const limitSentence = (
  limit: Pick<LimitReached, "key" | "limit" | "used" | "resetsAt">,
  resetText: string | null
): string => {
  const entitlement = entitlementOf(limit.key)
  if (limit.key === "automations.minInterval") {
    return `Your plan runs an automation at most every ${Math.round(limit.limit / 60)} minutes.`
  }
  if (entitlement.kind !== "meter") return `You have ${limit.used} ${entitlement.noun}, the most your plan allows.`

  const dollars = entitlement.unit === "usd"
  const amount = dollars ? `$${limit.limit.toFixed(2)} of` : String(limit.limit)
  const when = entitlement.period === "day" ? "today" : "this month"
  const reset = resetText === null ? "" : `; ${dollars ? "it resets" : "they reset"} at ${resetText}`
  return `You've used your ${amount} ${entitlement.noun} ${when}${reset}.`
}
