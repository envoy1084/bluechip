// Admins, their invites and sessions. An admin is added from the command line (`bin/admin.ts`), which also makes their
// invite: a one-time code for 24 hours (its SHA-256 stored), with which they enroll a passkey of their own
// (`AdminPasskeys`). A session is a random token in the `bluechip_admin` cookie, its SHA-256 stored with a short life
// (`ADMIN_SESSION_MINUTES`, 30), opened by a passkey's sign-in or, in an emergency, from the command line. A user's
// session never reaches an admin route, and an admin's never a user's: separate cookies, separate middleware.
import { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { AdminAuthentication, CurrentAdmin } from "@bluechip/domain/Auth"
import { NotFound, Unauthenticated } from "@bluechip/domain/Errors"
import type { AdminId } from "@bluechip/domain/Ids"
import { and, eq, gt, isNull } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { createHash, randomBytes } from "node:crypto"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { adminInvites, admins, adminSessions } from "./tables.ts"

/** The SHA-256 a session's token or an invite's code is stored as. */
export const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex")

/** Admins, their invites and their sessions. */
export class AdminAuth extends Context.Service<AdminAuth, {
  /** Adds an admin (`admin` may change things, `support` only look). */
  readonly add: (name: string, role: "admin" | "support") => Effect.Effect<AdminId>
  /** Removes an admin: their sessions end, and they can no longer enroll or sign in. */
  readonly remove: (adminId: AdminId) => Effect.Effect<void, NotFound>
  /** A one-time code for enrolling the admin's passkey, valid 24 hours; only its hash is kept. */
  readonly invite: (
    adminId: AdminId
  ) => Effect.Effect<{ readonly code: string; readonly expiresAt: DateTime.Utc }, NotFound>
  /** Opens a session for the admin: the token for the cookie, and when it ends. */
  readonly open: (adminId: AdminId) => Effect.Effect<{ readonly token: string; readonly expiresAt: DateTime.Utc }>
  /** The admin a live session's token belongs to. */
  readonly admin: (token: string) => Effect.Effect<CurrentAdmin["Service"] | undefined>
  /** A signed-in admin as the console shows them: their name and role. */
  readonly profile: (admin: CurrentAdmin["Service"]) => Effect.Effect<Admin>
  /** Ends the session of a token. */
  readonly revoke: (token: string) => Effect.Effect<void>
}>()("@bluechip/server/AdminAuth") {
  static readonly layer = Layer.effect(
    AdminAuth,
    Effect.gen(function*() {
      const db = yield* Database
      const minutes = yield* Config.Int("ADMIN_SESSION_MINUTES").pipe(Config.withDefault(30))

      return AdminAuth.of({
        add: Effect.fn("AdminAuth.add")(function*(name, role) {
          const id = typeid("admin").toString() as `admin_${string}`
          yield* db.insert(admins).values({ id, name, role, createdAt: yield* DateTime.now }).pipe(Effect.orDie)
          return id as AdminId
        }),
        remove: Effect.fn("AdminAuth.remove")(function*(adminId) {
          const id = adminId as `admin_${string}`
          const removed = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const [row] = yield* tx.update(admins).set({ removedAt: yield* DateTime.now })
                .where(and(eq(admins.id, id), isNull(admins.removedAt)))
                .returning({ id: admins.id })
              if (row !== undefined) yield* tx.delete(adminSessions).where(eq(adminSessions.adminId, id))
              return row !== undefined
            })
          ).pipe(Effect.orDie)
          if (!removed) return yield* new NotFound({ resource: "admin", id: adminId })
        }),
        invite: Effect.fn("AdminAuth.invite")(function*(adminId) {
          const id = adminId as `admin_${string}`
          const [admin] = yield* db.select({ id: admins.id }).from(admins)
            .where(and(eq(admins.id, id), isNull(admins.removedAt))).pipe(Effect.orDie)
          if (admin === undefined) return yield* new NotFound({ resource: "admin", id: adminId })

          const code = randomBytes(32).toString("base64url")
          const expiresAt = DateTime.add(yield* DateTime.now, { hours: 24 })
          yield* db.insert(adminInvites).values({ codeHash: hashOf(code), adminId: id, expiresAt }).pipe(Effect.orDie)
          return { code, expiresAt }
        }),
        open: Effect.fn("AdminAuth.open")(function*(adminId) {
          const now = yield* DateTime.now
          const token = randomBytes(32).toString("base64url")
          const expiresAt = DateTime.add(now, { minutes })
          yield* db.insert(adminSessions).values({
            tokenHash: hashOf(token),
            adminId: adminId as `admin_${string}`,
            expiresAt,
            createdAt: now
          }).pipe(Effect.orDie)
          return { token, expiresAt }
        }),
        admin: Effect.fn("AdminAuth.admin")(function*(token) {
          const [row] = yield* db.select({ id: admins.id, role: admins.role }).from(adminSessions)
            .innerJoin(admins, eq(admins.id, adminSessions.adminId))
            .where(and(
              eq(adminSessions.tokenHash, hashOf(token)),
              gt(adminSessions.expiresAt, yield* DateTime.now),
              isNull(admins.removedAt)
            )).pipe(Effect.orDie)
          return row === undefined ? undefined : { id: row.id as AdminId, role: row.role }
        }),
        profile: Effect.fn("AdminAuth.profile")(function*(admin) {
          // The session was live a moment ago, so the admin's row is there.
          const [row] = yield* db.select({ name: admins.name }).from(admins)
            .where(eq(admins.id, admin.id as `admin_${string}`)).pipe(Effect.orDie)
          return new Admin({ id: admin.id, name: row?.name ?? "", role: admin.role })
        }),
        revoke: Effect.fn("AdminAuth.revoke")(function*(token) {
          yield* db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashOf(token))).pipe(Effect.orDie)
        })
      })
    })
  )
}

/** Admin cookie → live admin session → `CurrentAdmin`; anything else is `Unauthenticated`. */
export const AdminAuthenticationLive = Layer.effect(
  AdminAuthentication,
  Effect.gen(function*() {
    const auth = yield* AdminAuth
    return AdminAuthentication.of({
      admin: Effect.fnUntraced(function*(httpEffect, { credential }) {
        const token = Redacted.value(credential)
        const admin = token === "" ? undefined : yield* auth.admin(token)
        if (admin === undefined) return yield* new Unauthenticated()
        return yield* Effect.provideService(httpEffect, CurrentAdmin, admin)
      })
    })
  })
)
