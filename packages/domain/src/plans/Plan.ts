/**
 * Plans and what a user gets: a plan is a named, versioned set of entitlements (a version never changes once used), an
 * assignment puts a user on one, and an override changes one key for one user, with a reason and an end. A user's
 * entitlements resolve from the three, purely, so the server's checks and the usage page agree.
 *
 * @since 0.0.0
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { AdminId, OverrideId, UserId } from "../Ids.ts"
import { EntitlementKey, ENTITLEMENTS, EntitlementValue, type Period } from "./Entitlements.ts"

/**
 * The plans bluechip offers: `free`, and the paid `plus` and `pro`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const PlanName = Schema.Literals(["free", "plus", "pro"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type PlanName = typeof PlanName.Type

/**
 * One version of a plan, with every entitlement's value.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Plan extends Schema.Class<Plan>("@bluechip/domain/plans/Plan/Plan")({
  name: PlanName,
  version: Schema.Int,
  entitlements: Schema.Record(EntitlementKey, EntitlementValue)
}) {}

const planFrom = (name: PlanName) =>
  new Plan({
    name,
    version: 1,
    entitlements: Object.fromEntries(
      Object.entries(ENTITLEMENTS).map(([key, entitlement]) => [key, entitlement[name]])
    ) as Record<EntitlementKey, EntitlementValue>
  })

/**
 * The `free` plan's first version, from the catalog.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const FREE_PLAN = planFrom("free")

/**
 * The `plus` plan's first version, from the catalog.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PLUS_PLAN = planFrom("plus")

/**
 * The `pro` plan's first version, from the catalog.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PRO_PLAN = planFrom("pro")

/**
 * Every plan version a user can be on: an assignment names one by name and version.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PLANS: ReadonlyArray<Plan> = [FREE_PLAN, PLUS_PLAN, PRO_PLAN]

/**
 * How long what a paid plan kept (chats past Free's retention, memories past Free's count) is kept after it ends, so
 * paying again within it loses nothing.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const KEEP_GRACE_DAYS = 30

/**
 * When what a plan ending at `until` kept starts to go: its end plus {@link KEEP_GRACE_DAYS}.
 *
 * **Example** (Plus ends on 22 Dec)
 *
 * ```ts import.meta.vitest
 * import { keptUntil } from "@bluechip/domain/plans/Plan"
 * import * as DateTime from "effect/DateTime"
 *
 * DateTime.formatIso(keptUntil(DateTime.makeUnsafe("2026-12-22T10:00:00Z"))) // => "2027-01-21T10:00:00.000Z"
 * ```
 *
 * @stability unstable
 * @category grace
 * @since 0.0.0
 */
export const keptUntil = (until: DateTime.Utc): DateTime.Utc => DateTime.add(until, { days: KEEP_GRACE_DAYS })

/**
 * Why a user is on a plan: everyone starts on the default, an admin moved them, or (later) they paid.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const AssignmentSource = Schema.Literals(["default", "admin", "billing"])

/**
 * Which plan a user is on, from when until when (`null`: open-ended).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Assignment extends Schema.Class<Assignment>("@bluechip/domain/plans/Plan/Assignment")({
  userId: UserId,
  plan: PlanName,
  version: Schema.Int,
  source: AssignmentSource,
  from: Schema.DateTimeUtc,
  until: Schema.NullOr(Schema.DateTimeUtc)
}) {}

/**
 * One entitlement changed for one user: support raising a limit, a beta tester's access. Always with a reason, who set
 * it, and until when (`null`: until removed).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Override extends Schema.Class<Override>("@bluechip/domain/plans/Plan/Override")({
  id: OverrideId,
  userId: UserId,
  key: EntitlementKey,
  value: EntitlementValue,
  reason: Schema.String.check(Schema.isMinLength(1)),
  setBy: AdminId,
  until: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc
}) {}

/**
 * Whether an override still applies at `now`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const isActive = (override: Pick<Override, "until">, now: DateTime.Utc): boolean =>
  override.until === null || DateTime.isGreaterThan(override.until, now)

/**
 * A user's entitlements at `now`: the plan's, each overridden by the latest override of its key still in force.
 *
 * **Example** (Support raised the agents limit)
 *
 * ```ts import.meta.vitest
 * import { FREE_PLAN, resolve } from "@bluechip/domain/plans/Plan"
 * import * as DateTime from "effect/DateTime"
 *
 * const now = DateTime.makeUnsafe("2026-11-30T12:00:00Z")
 * const raised = { key: "agents.max", value: 10, until: null, createdAt: now } as const
 * resolve(FREE_PLAN, [raised], now)["agents.max"] // => 10
 * ```
 *
 * @stability unstable
 * @category resolution
 * @since 0.0.0
 */
export const resolve = (
  plan: Plan,
  overrides: ReadonlyArray<Pick<Override, "key" | "value" | "until" | "createdAt">>,
  now: DateTime.Utc
): Readonly<Record<EntitlementKey, EntitlementValue>> => {
  const resolved = { ...plan.entitlements }
  const active = [...overrides]
    .filter((override) => isActive(override, now))
    .sort((a, b) => DateTime.toEpochMillis(a.createdAt) - DateTime.toEpochMillis(b.createdAt))
  for (const override of active) resolved[override.key] = override.value
  return resolved
}

/**
 * When a meter of `period` resets after `now`: the next UTC midnight, or the first of the next UTC month.
 *
 * @stability unstable
 * @category periods
 * @since 0.0.0
 */
export const resetsAt = (period: Period, now: DateTime.Utc): DateTime.Utc => {
  const date = new Date(DateTime.toEpochMillis(now))
  const next = period === "day"
    ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
  return DateTime.makeUnsafe(next)
}

/**
 * The start of the period of `period` that holds `now`: its UTC day or UTC month, as usage counters are keyed.
 *
 * @stability unstable
 * @category periods
 * @since 0.0.0
 */
export const periodOf = (period: Period, now: DateTime.Utc): string => {
  const iso = new Date(DateTime.toEpochMillis(now)).toISOString()
  return period === "day" ? iso.slice(0, 10) : iso.slice(0, 7)
}
