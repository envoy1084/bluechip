import { Device } from "@bluechip/domain/Account"
import type { CurrentUser, RecoveringUser } from "@bluechip/domain/Auth"
import { NotFound } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { Address, PasskeyId, SessionId, UserId } from "@bluechip/domain/Ids"
import { and, desc, eq, gt, isNotNull, isNull, ne } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { createHash, randomBytes } from "node:crypto"
import { typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { count, DevicesSignedOut } from "../../platform/telemetry/Metrics.ts"
import { accounts, passkeys } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { sessions } from "./tables.ts"

/** How long a session lasts; signing in again starts a new one. */
const SESSION_DAYS = 30

/** How long a session signed in with the recovery passkey lasts: long enough to make a recovery, no longer. */
const RECOVERY_MINUTES = 15

const hash = (token: string) => createHash("sha256").update(token).digest("hex")

type Scope = typeof sessions.$inferSelect["scope"]

/**
 * Sign-in sessions: a random token in the browser's cookie, only its hash stored. Each is a device the user can see
 * and sign out; `recovery` sessions (signed in with the recovery passkey) only reach the recovery's routes.
 */
export class Sessions extends Context.Service<Sessions, {
  /**
   * Starts a session for the passkey that signed in, on `device`; returns its token for the cookie and whether the
   * user had never signed in on that device before.
   */
  readonly create: (input: {
    readonly userId: UserId
    readonly passkeyId: PasskeyId
    readonly device: string
    readonly scope?: Scope | undefined
    /** Notify the user when this is a device they never signed in on (`newDevice`), with the session. */
    readonly tellNewDevice?: boolean | undefined
    readonly via?: "web" | "telegram" | undefined
  }) => Effect.Effect<{
    readonly id: SessionId
    readonly token: string
    readonly expiresAt: DateTime.Utc
    readonly newDevice: boolean
  }>
  /** The user and account behind a live (unexpired, unrevoked) account session; marks it seen. */
  readonly user: (token: string) => Effect.Effect<Option.Option<CurrentUser["Service"]>>
  /** Who is behind a live recovery session. */
  readonly recovering: (token: string) => Effect.Effect<Option.Option<RecoveringUser["Service"]>>
  readonly revoke: (token: string) => Effect.Effect<void>
  /** The user's devices signed in, most recently seen first. */
  readonly devices: (userId: UserId, current: SessionId) => Effect.Effect<ReadonlyArray<Device>>
  /** Signs out one of the user's devices. */
  readonly signOut: (userId: UserId, id: SessionId) => Effect.Effect<void, NotFound>
  /** Signs out every device of the user's but `keep` (none when it is omitted). */
  readonly signOutAll: (userId: UserId, keep?: SessionId | undefined) => Effect.Effect<void>
  /** The device a session was signed in on. */
  readonly deviceOf: (id: SessionId) => Effect.Effect<string | undefined>
  /** Signs out every device that signed in with one passkey (one that was removed). */
  readonly signOutPasskey: (passkeyId: string) => Effect.Effect<void>
}>()("@bluechip/server/Sessions") {
  static readonly layer = Layer.effect(
    Sessions,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const audit = yield* AuditLog
      const live = yield* LiveEvents
      const analytics = yield* Analytics

      // Each revoked session's audit entry and event, in the transaction that revoked it.
      const signedOut = Effect.fnUntraced(function*(
        tx: Transaction,
        userId: UserId,
        revoked: ReadonlyArray<{ readonly id: string; readonly device: string }>,
        actor: "user" | "system"
      ) {
        for (const session of revoked) {
          yield* audit.record(tx, {
            userId,
            actor,
            via: "web",
            action: "auth.signOut",
            target: { type: "session", id: session.id },
            outcome: "allowed",
            summary: `${session.device} signed out`
          })
          yield* events.append(tx, { _tag: "SignedOut", sessionId: session.id as SessionId }, {
            userId,
            account: null
          })
        }
      })

      const told = (userId: UserId) =>
        Effect.andThen(events.wake, live.publish(LiveEvent.cases.AccountChanged.make({}), userId))

      const create = Effect.fn("Sessions.create")(function*(input: {
        readonly userId: UserId
        readonly passkeyId: PasskeyId
        readonly device: string
        readonly scope?: Scope | undefined
        readonly tellNewDevice?: boolean | undefined
        readonly via?: "web" | "telegram" | undefined
      }) {
        const scope = input.scope ?? "account"
        const token = randomBytes(32).toString("base64url")
        const createdAt = yield* DateTime.now
        const expiresAt = scope === "recovery" ?
          DateTime.add(createdAt, { minutes: RECOVERY_MINUTES }) :
          DateTime.add(createdAt, { days: SESSION_DAYS })
        const id = typeid("session").toString() as `session_${string}`

        // The session, its audit entry and its event (a new device's notification is made from it), in one
        // transaction.
        const newDevice = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [seen] = yield* tx.select({ id: sessions.id }).from(sessions).where(and(
              eq(sessions.userId, input.userId as `user_${string}`),
              eq(sessions.device, input.device),
              eq(sessions.scope, "account")
            )).limit(1)
            yield* tx.insert(sessions).values({
              id,
              userId: input.userId as `user_${string}`,
              passkeyId: input.passkeyId as `passkey_${string}`,
              tokenHash: hash(token),
              scope,
              device: input.device,
              createdAt,
              lastSeenAt: createdAt,
              expiresAt
            })
            const newDevice = scope === "account" && seen === undefined
            yield* audit.record(tx, {
              userId: input.userId,
              actor: "user",
              via: input.via ?? "web",
              action: "auth.signIn",
              target: { type: "session", id },
              outcome: "allowed",
              summary: scope === "recovery" ?
                `Signed in with a recovery key on ${input.device}` :
                `Signed in on ${input.device}`
            })
            yield* events.append(tx, {
              _tag: "SignedIn",
              sessionId: id as SessionId,
              passkeyId: input.passkeyId,
              newDevice: newDevice && input.tellNewDevice === true
            }, { userId: input.userId, account: null })
            return newDevice
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        if (newDevice && input.tellNewDevice === true) {
          yield* live.publish(LiveEvent.cases.AccountChanged.make({}), input.userId)
        }
        return { id: id as SessionId, token, expiresAt, newDevice }
      })

      const liveSession = (token: string, scope: Scope, now: DateTime.Utc) =>
        db.select({
          id: sessions.id,
          userId: sessions.userId,
          address: accounts.address,
          passkeyId: sessions.passkeyId,
          lastSeenAt: sessions.lastSeenAt
        })
          .from(sessions)
          .innerJoin(accounts, eq(accounts.userId, sessions.userId))
          .where(and(
            eq(sessions.tokenHash, hash(token)),
            eq(sessions.scope, scope),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
            isNotNull(sessions.passkeyId)
          ))
          .pipe(Effect.orDie)

      const user = Effect.fn("Sessions.user")(function*(token: string) {
        const now = yield* DateTime.now
        const [row] = yield* liveSession(token, "account", now)
        if (row === undefined) return Option.none()

        // At most one write a minute per device: every request reads the session.
        if (row.lastSeenAt === null || DateTime.isLessThan(row.lastSeenAt, DateTime.subtract(now, { minutes: 1 }))) {
          yield* db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.id)).pipe(Effect.orDie)
        }
        return Option.some({
          id: row.userId as UserId,
          account: row.address as Address,
          passkey: row.passkeyId as PasskeyId,
          session: row.id as SessionId
        })
      })

      const recovering = Effect.fn("Sessions.recovering")(function*(token: string) {
        const [row] = yield* liveSession(token, "recovery", yield* DateTime.now)
        return Option.fromNullishOr(row).pipe(
          Option.map((found) => ({
            id: found.userId as UserId,
            account: found.address as Address,
            passkey: found.passkeyId as PasskeyId,
            session: found.id as SessionId
          }))
        )
      })

      const revoke = Effect.fn("Sessions.revoke")(function*(token: string) {
        const now = yield* DateTime.now
        const revoked = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const revoked = yield* tx.update(sessions).set({ revokedAt: now })
              .where(and(eq(sessions.tokenHash, hash(token)), isNull(sessions.revokedAt)))
              .returning({ id: sessions.id, userId: sessions.userId, device: sessions.device })
            for (const session of revoked) yield* signedOut(tx, session.userId as UserId, [session], "user")
            return revoked
          })
        ).pipe(Effect.orDie)
        if (revoked.length > 0) yield* events.wake
      })

      const devices = Effect.fn("Sessions.devices")(function*(userId: UserId, current: SessionId) {
        const rows = yield* db.select({ session: sessions, passkey: passkeys.label }).from(sessions)
          .leftJoin(passkeys, eq(passkeys.id, sessions.passkeyId))
          .where(and(
            eq(sessions.userId, userId as `user_${string}`),
            eq(sessions.scope, "account"),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, yield* DateTime.now),
            isNotNull(sessions.passkeyId)
          ))
          .orderBy(desc(sessions.lastSeenAt))
          .pipe(Effect.orDie)
        return rows.map(({ passkey, session }) =>
          new Device({
            id: session.id as SessionId,
            device: session.device,
            passkey,
            current: session.id === current,
            signedInAt: session.createdAt,
            lastSeenAt: session.lastSeenAt ?? session.createdAt
          })
        )
      })

      const signOut = Effect.fn("Sessions.signOut")(function*(userId: UserId, id: SessionId) {
        const now = yield* DateTime.now
        const revoked = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const revoked = yield* tx.update(sessions).set({ revokedAt: now }).where(and(
              eq(sessions.id, id as `session_${string}`),
              eq(sessions.userId, userId as `user_${string}`),
              isNull(sessions.revokedAt)
            )).returning({ id: sessions.id, device: sessions.device })
            yield* signedOut(tx, userId, revoked, "user")
            return revoked
          })
        ).pipe(Effect.orDie)
        if (revoked.length === 0) return yield* new NotFound({ resource: "device", id })
        yield* told(userId)
        yield* count(DevicesSignedOut, { scope: "one" })
        yield* analytics.capture(userId, { _tag: "device_signed_out", scope: "one" }, { id })
      })

      const signOutAll = Effect.fn("Sessions.signOutAll")(function*(userId: UserId, keep?: SessionId | undefined) {
        const now = yield* DateTime.now
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const revoked = yield* tx.update(sessions).set({ revokedAt: now }).where(and(
              eq(sessions.userId, userId as `user_${string}`),
              isNull(sessions.revokedAt),
              keep === undefined ? undefined : ne(sessions.id, keep as `session_${string}`)
            )).returning({ id: sessions.id, device: sessions.device })
            yield* signedOut(tx, userId, revoked, keep === undefined ? "system" : "user")
          })
        ).pipe(Effect.orDie)
        yield* told(userId)
        yield* count(DevicesSignedOut, { scope: keep === undefined ? "all" : "others" })
        if (keep !== undefined) {
          yield* analytics.capture(userId, { _tag: "device_signed_out", scope: "others" }, {
            id: `${keep}:${DateTime.formatIso(now)}`
          })
        }
      })

      // In the caller's transaction: a removed passkey's sessions end with its removal, which is audited for itself.
      const signOutPasskey = Effect.fn("Sessions.signOutPasskey")(function*(passkeyId: string) {
        yield* db.update(sessions).set({ revokedAt: yield* DateTime.now }).where(and(
          eq(sessions.passkeyId, passkeyId as `passkey_${string}`),
          isNull(sessions.revokedAt)
        )).pipe(Effect.orDie)
      })

      const deviceOf = Effect.fn("Sessions.deviceOf")(function*(id: SessionId) {
        const [row] = yield* db.select({ device: sessions.device }).from(sessions)
          .where(eq(sessions.id, id as `session_${string}`)).pipe(Effect.orDie)
        return row?.device
      })

      return Sessions.of({
        deviceOf,
        create,
        user,
        recovering,
        revoke,
        devices,
        signOut,
        signOutAll,
        signOutPasskey
      })
    })
  )
}
