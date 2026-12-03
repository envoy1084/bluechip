// What admins do for a user, each with a reason, each in the user's audit log as `actor: admin` in the change's own
// transaction: overriding an entitlement, removing an override, moving them to a plan; and, for everyone, flipping a
// switch (told as `SwitchChanged`, bluechip's own event). Support may only look: changes need the `admin` role. Every change drops the user's cached entitlements.
import type { CurrentAdmin } from "@bluechip/domain/Auth"
import { Conflict, Forbidden, NotFound } from "@bluechip/domain/Errors"
import type { OverrideId, UserId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { EntitlementKey, EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import { Assignment, FREE_PLAN, Override, type PlanName } from "@bluechip/domain/plans/Plan"
import type { Switch, SwitchName } from "@bluechip/domain/plans/Switches"
import { and, eq, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { users } from "../accounts/tables.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { entitlementOverrides, userPlans } from "../plans/tables.ts"

type Admin = CurrentAdmin["Service"]

const toOverride = (row: typeof entitlementOverrides.$inferSelect) =>
  new Override({
    id: row.id as OverrideId,
    userId: row.userId as UserId,
    key: row.key,
    value: row.value,
    reason: row.reason,
    setBy: row.setBy as Override["setBy"],
    until: row.until,
    createdAt: row.createdAt
  })

/** Admins' changes. */
export class AdminActions extends Context.Service<AdminActions, {
  readonly setOverride: (admin: Admin, userId: UserId, change: {
    readonly key: EntitlementKey
    readonly value: EntitlementValue
    readonly until: DateTime.Utc | null
    readonly reason: string
  }) => Effect.Effect<Override, NotFound | Forbidden>
  readonly removeOverride: (
    admin: Admin,
    id: OverrideId,
    reason: string
  ) => Effect.Effect<Override, NotFound | Forbidden>
  readonly assignPlan: (
    admin: Admin,
    userId: UserId,
    plan: PlanName,
    reason: string,
    until: DateTime.Utc | null
  ) => Effect.Effect<Assignment, NotFound | Forbidden | Conflict>
  readonly setSwitch: (admin: Admin, name: SwitchName, change: {
    readonly on: boolean
    readonly stocks: ReadonlyArray<StockSymbol>
    readonly reason: string
  }) => Effect.Effect<Switch, Forbidden>
}>()("@bluechip/server/AdminActions") {
  static readonly layer = Layer.effect(
    AdminActions,
    Effect.gen(function*() {
      const db = yield* Database
      const audit = yield* AuditLog
      const entitlements = yield* Entitlements
      const switches = yield* Switches
      const events = yield* EventLog

      const mayChange = (admin: Admin) => admin.role === "admin" ? Effect.void : Effect.fail(new Forbidden())
      const userExists = Effect.fnUntraced(function*(userId: UserId) {
        const [row] = yield* db.select({ id: users.id }).from(users).where(eq(users.id, userId as `user_${string}`))
          .pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "user", id: userId })
      })

      const setOverride = Effect.fn("AdminActions.setOverride")(function*(admin: Admin, userId: UserId, change: {
        readonly key: EntitlementKey
        readonly value: EntitlementValue
        readonly until: DateTime.Utc | null
        readonly reason: string
      }) {
        yield* mayChange(admin)
        yield* userExists(userId)
        const now = yield* DateTime.now
        const row = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.insert(entitlementOverrides).values({
              id: typeid("override").toString() as `override_${string}`,
              userId: userId as `user_${string}`,
              key: change.key,
              value: change.value,
              reason: change.reason,
              setBy: admin.id as `admin_${string}`,
              until: change.until,
              createdAt: now
            }).returning()
            yield* audit.record(tx, {
              userId,
              actor: "admin",
              actorId: admin.id,
              via: "admin",
              action: "override.set",
              target: { type: "entitlement", id: change.key },
              outcome: "allowed",
              reason: change.reason,
              summary: `${change.key} set to ${JSON.stringify(change.value)}`,
              changes: { key: change.key, value: change.value }
            })
            return row!
          })
        ).pipe(Effect.orDie)
        yield* entitlements.invalidate(userId)
        return toOverride(row)
      })

      const removeOverride = Effect.fn("AdminActions.removeOverride")(function*(
        admin: Admin,
        id: OverrideId,
        reason: string
      ) {
        yield* mayChange(admin)
        const now = yield* DateTime.now
        const row = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.update(entitlementOverrides).set({ removedAt: now })
              .where(
                and(eq(entitlementOverrides.id, id as `override_${string}`), isNull(entitlementOverrides.removedAt))
              )
              .returning()
            if (row === undefined) return undefined
            yield* audit.record(tx, {
              userId: row.userId as UserId,
              actor: "admin",
              actorId: admin.id,
              via: "admin",
              action: "override.removed",
              target: { type: "entitlement", id: row.key },
              outcome: "allowed",
              reason,
              summary: `${row.key} back to the plan's`
            })
            return row
          })
        ).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "override", id })
        yield* entitlements.invalidate(row.userId as UserId)
        return toOverride(row)
      })

      const assignPlan = Effect.fn("AdminActions.assignPlan")(function*(
        admin: Admin,
        userId: UserId,
        plan: PlanName,
        reason: string,
        until: DateTime.Utc | null
      ) {
        yield* mayChange(admin)
        yield* userExists(userId)
        const { plan: current } = yield* entitlements.resolve(userId)
        if (current.name === plan) return yield* new Conflict({ reason: "samePlan" })
        const now = yield* DateTime.now
        // `free` has one version; a plan of several versions assigns its latest.
        const version = FREE_PLAN.version
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.update(userPlans).set({ until: now })
              .where(and(eq(userPlans.userId, userId as `user_${string}`), isNull(userPlans.until)))
            yield* tx.insert(userPlans).values({
              id: crypto.randomUUID(),
              userId: userId as `user_${string}`,
              plan,
              version,
              source: "admin",
              reason,
              from: now,
              until
            })
            yield* audit.record(tx, {
              userId,
              actor: "admin",
              actorId: admin.id,
              via: "admin",
              action: "plan.assigned",
              target: { type: "plan", id: `${plan}@${version}` },
              outcome: "allowed",
              reason,
              summary: until === null ? `Moved to ${plan}` : `Moved to ${plan} until ${DateTime.formatIso(until)}`
            })
          })
        ).pipe(Effect.orDie)
        yield* entitlements.invalidate(userId)
        return new Assignment({ userId, plan, version, source: "admin", from: now, until })
      })

      const setSwitch = Effect.fn("AdminActions.setSwitch")(function*(admin: Admin, name: SwitchName, change: {
        readonly on: boolean
        readonly stocks: ReadonlyArray<StockSymbol>
        readonly reason: string
      }) {
        yield* mayChange(admin)
        const changed = yield* switches.set(name, change, admin.id)
        yield* events.write(
          { _tag: "SwitchChanged", name, on: change.on, by: admin.id, reason: change.reason },
          { userId: null, account: null }
        )
        return changed
      })

      return AdminActions.of({ setOverride, removeOverride, assignPlan, setSwitch })
    })
  )
}
