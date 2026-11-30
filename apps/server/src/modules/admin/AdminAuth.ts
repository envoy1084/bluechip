// Admins' sessions: a random token in the `bluechip_admin` cookie, its SHA-256 stored with a short life
// (`ADMIN_SESSION_MINUTES`, 30), opened only from the command line (`bin/admin.ts`). A user's session never reaches
// an admin route, and an admin's never a user's: separate cookies, separate middleware.
import { AdminAuthentication, CurrentAdmin } from "@bluechip/domain/Auth"
import { Unauthenticated } from "@bluechip/domain/Errors"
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
import { admins, adminSessions } from "./tables.ts"

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex")

/** Admins and their sessions. */
export class AdminAuth extends Context.Service<AdminAuth, {
  /** Adds an admin (`admin` may change things, `support` only look). */
  readonly add: (name: string, role: "admin" | "support") => Effect.Effect<AdminId>
  /** Opens a session for the admin: the token for the cookie, and when it ends. */
  readonly open: (adminId: AdminId) => Effect.Effect<{ readonly token: string; readonly expiresAt: DateTime.Utc }>
  /** The admin a live session's token belongs to. */
  readonly admin: (token: string) => Effect.Effect<CurrentAdmin["Service"] | undefined>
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
