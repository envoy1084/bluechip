// What each user may do, and what they've used: their plan version's entitlements with their overrides on top
// (`resolve`, cached in Valkey for 60 s and dropped on any change), counts checked by the feature that creates
// (`check`, inside its transaction with the user's row locked), and meters consumed atomically (`consume`: the
// usage event and its counter in one transaction, refused past the limit). A metered fact is counted once however
// often it is replayed: its event's id is a UUIDv5 of the user, the meter and the fact.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { LimitReached } from "@bluechip/domain/Errors"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { UserId } from "@bluechip/domain/Ids"
import { type EntitlementKey, entitlementOf, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import { type Meter, METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import {
  FREE_PLAN,
  KEEP_GRACE_DAYS,
  Override,
  periodOf,
  type Plan,
  PLANS,
  resetsAt,
  resolve
} from "@bluechip/domain/plans/Plan"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { createHash } from "node:crypto"
import { Database, type Executor } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { count, LimitsReached } from "../../platform/telemetry/Metrics.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { entitlementOverrides, usageCounters, usageEvents, userPlans } from "./tables.ts"

const CACHE_SECONDS = 60

// A plan version by name and version (`PLANS`), or free.
const planOf = (name: string, version: number): Plan =>
  PLANS.find((plan) => plan.name === name && plan.version === version) ?? FREE_PLAN

// The UUIDv5 (RFC 9562, SHA-1) of the user's fact for a meter, in bluechip's usage namespace.
const USAGE_NAMESPACE = Buffer.from("6f1d8b3a2c4e4a6f9b0d1e2f3a4b5c6d", "hex")
const usageIdOf = (userId: UserId, meter: Meter, fact: string): string => {
  const hash = createHash("sha1").update(USAGE_NAMESPACE).update(`${userId}:${meter}:${fact}`).digest()
  hash[6] = (hash[6]! & 0x0f) | 0x50
  hash[8] = (hash[8]! & 0x3f) | 0x80
  const hex = hash.subarray(0, 16).toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const Resolved = Schema.Struct({
  plan: Schema.String,
  version: Schema.Int,
  entitlements: Schema.Record(Schema.String, Schema.Unknown)
})

class Refused extends Data.TaggedError("Refused")<{ readonly used: number }> {}

/** A user's plan and entitlements, resolved. */
export interface Resolution {
  readonly plan: Plan
  readonly entitlements: Readonly<Record<EntitlementKey, EntitlementValue>>
}

/** Plans, entitlements and usage. */
export class Entitlements extends Context.Service<Entitlements, {
  readonly resolve: (userId: UserId) => Effect.Effect<Resolution>
  /** A number-valued entitlement's limit for the user (a count, a meter's, a duration's). */
  readonly limitOf: (userId: UserId, key: EntitlementKey) => Effect.Effect<number>
  /**
   * What the user keeps under a limit that deletes (chat retention, memories): the larger of the plan in force's and
   * every plan that ended within `KEEP_GRACE_DAYS`, so paying again within the grace loses nothing.
   */
  readonly keptLimitOf: (userId: UserId, key: EntitlementKey) => Effect.Effect<number>
  /** bluechip's fee on the user's trades, in basis points: the plan's rate, never over the catalog's maximum. */
  readonly feeBps: (userId: UserId) => Effect.Effect<number>
  /** Refuses with `LimitReached` when `using` (the count now, before creating one more) is at the limit. */
  readonly check: (userId: UserId, key: EntitlementKey, using: number) => Effect.Effect<void, LimitReached>
  /** Refuses with `LimitReached` when `value` is under the plan's least (a duration, as `automations.minInterval`). */
  readonly checkAtLeast: (userId: UserId, key: EntitlementKey, value: number) => Effect.Effect<void, LimitReached>
  /** Refuses a feature the user's plan has switched off (a flag set to `false`). */
  readonly requireFlag: (userId: UserId, key: EntitlementKey) => Effect.Effect<void, LimitReached>
  /**
   * Counts `quantity` of `meter` for the fact `fact`, refused (counting nothing) past its limit; a fact counted before
   * isn't counted again. `limited: false` counts what has already happened (gas once paid) without refusing.
   */
  readonly consume: (
    userId: UserId,
    meter: Meter,
    quantity: number,
    options: { readonly fact: string; readonly limited?: boolean | undefined; readonly tx?: Executor | undefined }
  ) => Effect.Effect<void, LimitReached>
  /** What the user has used of `meter` this period. */
  readonly used: (
    userId: UserId,
    meter: Meter,
    options?: { readonly tx?: Executor | undefined }
  ) => Effect.Effect<number>
  /** The user's plan, overrides and every meter, as `GET /plan` shows them. */
  readonly usage: (userId: UserId) => Effect.Effect<PlanUsage>
  /** Forgets the user's cached entitlements, after an override or a plan change. */
  readonly invalidate: (userId: UserId) => Effect.Effect<void>
}>()("@bluechip/server/Entitlements") {
  static readonly layer = Layer.effect(
    Entitlements,
    Effect.gen(function*() {
      const db = yield* Database
      const deployment = yield* ChainDeployment
      const redis = yield* Redis.Redis
      const events = yield* EventLog
      const analytics = yield* Analytics
      const cacheKey = (userId: UserId) => `${VALKEY_PREFIX}entitlements:${userId}`
      const codec = Schema.fromJsonString(Resolved)

      const overridesOf = (userId: UserId) =>
        db.select().from(entitlementOverrides).where(and(
          eq(entitlementOverrides.userId, userId as `user_${string}`),
          isNull(entitlementOverrides.removedAt)
        )).pipe(Effect.orDie)

      const fromDatabase = Effect.fnUntraced(function*(userId: UserId) {
        const now = yield* DateTime.now
        // The latest assignment that has started: one paid to start later (a smaller plan after a larger) waits.
        const [assigned] = yield* db.select().from(userPlans)
          .where(and(eq(userPlans.userId, userId as `user_${string}`), lte(userPlans.from, now)))
          .orderBy(desc(userPlans.from)).limit(1).pipe(Effect.orDie)
        // A plan past its `until` has lapsed: back to free, pausing nothing (`keptLimitOf` holds what it kept a while).
        const inForce = assigned !== undefined &&
          (assigned.until === null || DateTime.isGreaterThan(assigned.until, now))
        const plan = inForce ? planOf(assigned.plan, assigned.version) : FREE_PLAN
        return { plan, entitlements: resolve(plan, yield* overridesOf(userId), now) }
      })

      const resolveUser = Effect.fn("Entitlements.resolve")(function*(userId: UserId) {
        const cached = yield* redis.send<string | null>("GET", cacheKey(userId)).pipe(
          Effect.flatMap((value) =>
            value === null ? Effect.succeed(undefined) : Schema.decodeUnknownEffect(codec)(value)
          ),
          Effect.orElseSucceed(() => undefined)
        )
        if (cached !== undefined) {
          return {
            plan: planOf(cached.plan, cached.version),
            entitlements: cached.entitlements as Record<EntitlementKey, EntitlementValue>
          }
        }

        const resolved = yield* fromDatabase(userId)
        yield* Schema.encodeEffect(codec)({
          plan: resolved.plan.name,
          version: resolved.plan.version,
          entitlements: resolved.entitlements
        }).pipe(
          Effect.flatMap((value) => redis.send("SET", cacheKey(userId), value, "EX", String(CACHE_SECONDS))),
          Effect.ignore
        )
        return resolved
      })

      const limitOf = Effect.fnUntraced(function*(userId: UserId, key: EntitlementKey) {
        const value = (yield* resolveUser(userId)).entitlements[key]
        return typeof value === "number" ? value : Number.POSITIVE_INFINITY
      })

      const keptLimitOf = Effect.fn("Entitlements.keptLimitOf")(function*(userId: UserId, key: EntitlementKey) {
        const now = yield* DateTime.now
        const lapsed = yield* db.select({ plan: userPlans.plan, version: userPlans.version }).from(userPlans)
          .where(and(
            eq(userPlans.userId, userId as `user_${string}`),
            gt(userPlans.until, DateTime.subtract(now, { days: KEEP_GRACE_DAYS })),
            lte(userPlans.until, now)
          )).pipe(Effect.orDie)

        const kept = lapsed.map((row) => planOf(row.plan, row.version).entitlements[key])
          .filter((value): value is number => typeof value === "number")
        return Math.max(yield* limitOf(userId, key), ...kept)
      })

      // A refusal is told once: the event log (the plan area refreshes), its metric and analytics event, and the
      // reason the caller gives.
      const refuse = Effect.fnUntraced(function*(userId: UserId, key: EntitlementKey, limit: number, used: number) {
        const period = entitlementOf(key).period
        const fact: DomainEvent = { _tag: "LimitReached", key, limit }
        const written = yield* events.write(fact, { userId, account: null })
        yield* count(LimitsReached, { entitlement: key })
        yield* analytics.capture(userId, { _tag: "limit_reached", entitlement: key, limit }, {
          id: written.id,
          at: written.at
        })
        return yield* new LimitReached({
          key,
          limit,
          used,
          resetsAt: period === null ? null : resetsAt(period, yield* DateTime.now)
        })
      })

      const check = Effect.fn("Entitlements.check")(function*(userId: UserId, key: EntitlementKey, using: number) {
        const limit = yield* limitOf(userId, key)
        if (using >= limit) return yield* refuse(userId, key, limit, using)
      })

      const checkAtLeast = Effect.fn("Entitlements.checkAtLeast")(
        function*(userId: UserId, key: EntitlementKey, value: number) {
          const least = (yield* resolveUser(userId)).entitlements[key]
          if (typeof least === "number" && value < least) return yield* refuse(userId, key, least, value)
        }
      )

      const requireFlag = Effect.fn("Entitlements.requireFlag")(function*(userId: UserId, key: EntitlementKey) {
        if ((yield* resolveUser(userId)).entitlements[key] === false) return yield* refuse(userId, key, 0, 0)
      })

      const consume = Effect.fn("Entitlements.consume")(function*(
        userId: UserId,
        meter: Meter,
        quantity: number,
        options: { readonly fact: string; readonly limited?: boolean | undefined; readonly tx?: Executor | undefined }
      ) {
        const now = yield* DateTime.now
        const key = METERS[meter].limit
        const { plan } = yield* resolveUser(userId)
        const limit = key === null || options.limited === false ? Number.POSITIVE_INFINITY : yield* limitOf(userId, key)
        const period = periodOf(key === null ? "month" : entitlementOf(key).period ?? "month", now)

        const counted = Effect.fnUntraced(function*(tx: Executor) {
          // The key holds the month it's counted in: a fact replayed after the month turned was counted in the last.
          const id = usageIdOf(userId, meter, options.fact)
          const month = DateTime.startOf(now, "month")
          const [before] = yield* tx.select({ id: usageEvents.id }).from(usageEvents).where(and(
            eq(usageEvents.id, id),
            eq(usageEvents.at, DateTime.subtract(month, { months: 1 }))
          )).limit(1)
          if (before !== undefined) return

          const [written] = yield* tx.insert(usageEvents).values({
            id,
            userId: userId as `user_${string}`,
            meter,
            quantity,
            fact: options.fact,
            period,
            plan: plan.name,
            version: plan.version,
            at: month,
            recordedAt: now
          }).onConflictDoNothing().returning({ id: usageEvents.id })
          if (written === undefined) return
          if (quantity > limit) return yield* new Refused({ used: 0 })

          const finite = Number.isFinite(limit)
          const [total] = yield* tx.insert(usageCounters).values({
            userId: userId as `user_${string}`,
            meter,
            period,
            total: quantity
          }).onConflictDoUpdate({
            target: [usageCounters.userId, usageCounters.meter, usageCounters.period],
            set: { total: sql`${usageCounters.total} + ${quantity}` },
            ...(finite ? { setWhere: sql`${usageCounters.total} + ${quantity} <= ${limit}` } : {})
          }).returning({ total: usageCounters.total })
          if (total === undefined) return yield* new Refused({ used: yield* usedIn(tx, userId, meter, period) })
        })

        // In its own transaction, or a savepoint of the caller's: a refusal takes its usage event back with it.
        const result = yield* (options.tx ?? db).transaction((tx) => counted(tx)).pipe(
          Effect.map(() => undefined),
          Effect.catchTag("Refused", (refused) => Effect.succeed(refused)),
          Effect.orDie
        )
        if (result !== undefined) return yield* refuse(userId, key!, limit, result.used)
      })

      const usedIn = (tx: Executor, userId: UserId, meter: Meter, period: string) =>
        tx.select({ total: usageCounters.total }).from(usageCounters).where(and(
          eq(usageCounters.userId, userId as `user_${string}`),
          eq(usageCounters.meter, meter),
          eq(usageCounters.period, period)
        )).pipe(Effect.map(([row]) => row?.total ?? 0))

      const used = Effect.fn("Entitlements.used")(function*(
        userId: UserId,
        meter: Meter,
        options: { readonly tx?: Executor | undefined } = {}
      ) {
        const key = METERS[meter].limit
        const period = periodOf(key === null ? "month" : entitlementOf(key).period ?? "month", yield* DateTime.now)
        return yield* usedIn(options.tx ?? db, userId, meter, period).pipe(Effect.orDie)
      })

      const usage = Effect.fn("Entitlements.usage")(function*(userId: UserId) {
        const now = yield* DateTime.now
        const resolved = yield* resolveUser(userId)
        const overrides = yield* overridesOf(userId)
        const meters = yield* Effect.forEach(Object.keys(METERS) as Array<Meter>, (meter) =>
          Effect.gen(function*() {
            const key = METERS[meter].limit
            const value = key === null ? null : resolved.entitlements[key]
            const period = key === null ? "month" : entitlementOf(key).period ?? "month"
            return new MeterUsage({
              meter,
              used: yield* used(userId, meter),
              limit: typeof value === "number" ? value : null,
              resetsAt: resetsAt(period, now)
            })
          }))
        return new PlanUsage({
          plan: resolved.plan.name,
          version: resolved.plan.version,
          entitlements: resolved.entitlements,
          overrides: overrides.map((row) =>
            new Override({
              id: row.id as Override["id"],
              userId,
              key: row.key,
              value: row.value,
              reason: row.reason,
              setBy: row.setBy as Override["setBy"],
              until: row.until,
              createdAt: row.createdAt
            })
          ),
          meters
        })
      })

      const invalidate = (userId: UserId) => redis.send("DEL", cacheKey(userId)).pipe(Effect.ignore)

      const feeBps = (userId: UserId) =>
        Effect.map(limitOf(userId, "trading.feeBps"), (bps) => Math.min(bps, deployment.fee.maxBps))

      return Entitlements.of({
        resolve: resolveUser,
        limitOf,
        keptLimitOf,
        feeBps,
        check,
        checkAtLeast,
        requireFlag,
        consume,
        used,
        usage,
        invalidate
      })
    })
  )
}
