/**
 * The plan's notifications: a limit reached (once a day per limit, however often it's hit) and the month's sponsored
 * gas running low (once a month, past 80%).
 *
 * @since 0.0.0
 */
import { type EntitlementKey, entitlementOf } from "../plans/Entitlements.ts"
import type { NotificationDraft } from "./Notification.ts"

/**
 * The share of the month's sponsored gas past which the user is told: 80%.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SPONSORSHIP_LOW = 0.8

/**
 * A limit reached on `day` (UTC, `2026-11-30`), told once that day.
 *
 * **Example** (Agent trades)
 *
 * ```ts import.meta.vitest
 * import { notificationOfLimit } from "@bluechip/domain/notifications/PlanDrafts"
 *
 * notificationOfLimit({ key: "intents.agentPerDay", limit: 100 }, "2026-11-30").dedupeKey
 * // => "limit:intents.agentPerDay:2026-11-30"
 * ```
 *
 * @stability unstable
 * @category drafts
 * @since 0.0.0
 */
export const notificationOfLimit = (
  limit: { readonly key: EntitlementKey; readonly limit: number },
  day: string
): NotificationDraft => {
  const entitlement = entitlementOf(limit.key)
  const amount = entitlement.unit === "usd" ? `$${limit.limit.toFixed(2)} of` : String(limit.limit)
  const when = entitlement.period === "day" ? "today" : "this month"
  return {
    kind: "limitReached",
    title: `You've reached your ${entitlement.noun}`,
    // A count (agents, active automations) never resets: one has to go before another can.
    body: entitlement.period === null
      ? `Your plan allows ${amount} ${entitlement.noun}.`
      : `Your plan allows ${amount} ${entitlement.noun} ${when}; more waits until it resets.`,
    link: "/settings/plan",
    subjectType: "entitlement",
    subjectId: limit.key,
    dedupeKey: `limit:${limit.key}:${day}`
  }
}

/**
 * The month's (`2026-11`) sponsored gas past `SPONSORSHIP_LOW`, told once that month; `undefined` below it.
 *
 * **Example** (Most of $2 used)
 *
 * ```ts import.meta.vitest
 * import { notificationOfSponsorship } from "@bluechip/domain/notifications/PlanDrafts"
 *
 * notificationOfSponsorship({ usedUsd: 1.7, limitUsd: 2 }, "2026-11")?.dedupeKey // => "sponsorship:2026-11"
 * ```
 *
 * @stability unstable
 * @category drafts
 * @since 0.0.0
 */
export const notificationOfSponsorship = (
  gas: { readonly usedUsd: number; readonly limitUsd: number },
  month: string
): NotificationDraft | undefined => {
  if (gas.limitUsd <= 0 || gas.usedUsd < gas.limitUsd * SPONSORSHIP_LOW) return undefined
  return {
    kind: "sponsorshipLow",
    title: "Sponsored gas is running low",
    body:
      `$${gas.usedUsd.toFixed(2)} of this month's $${gas.limitUsd.toFixed(2)} is used. After it, trades pay their ` +
      "gas as your gas setting says.",
    link: "/settings/gas",
    subjectType: null,
    subjectId: null,
    dedupeKey: `sponsorship:${month}`
  }
}
