// Support's access to a user's history: read-only, and every opening recorded in that user's audit log with the
// reason given (`support.view`). Support never acts as the user.
import type { AdminId, UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { AuditLog } from "./AuditLog.ts"

/** Read-only views of a user's history, for support. */
export class SupportAccess extends Context.Service<SupportAccess, {
  /** Opens `userId`'s history for `admin`, recording why: their latest audit entries and events. */
  readonly open: (admin: AdminId, userId: UserId, reason: string) => Effect.Effect<{
    readonly audit: Effect.Success<ReturnType<AuditLog["Service"]["page"]>>
    readonly events: Effect.Success<ReturnType<EventLog["Service"]["read"]>>
  }>
}>()("@bluechip/server/SupportAccess") {
  static readonly layer = Layer.effect(
    SupportAccess,
    Effect.gen(function*() {
      const db = yield* Database
      const audit = yield* AuditLog
      const log = yield* EventLog

      const open = Effect.fn("SupportAccess.open")(function*(admin: AdminId, userId: UserId, reason: string) {
        yield* audit.record(db, {
          userId,
          actor: "support",
          actorId: admin,
          via: "admin",
          action: "support.view",
          target: { type: "user", id: userId },
          outcome: "allowed",
          reason,
          summary: "Support opened this account's history."
        })
        return {
          audit: yield* audit.page(userId, { size: 50 }),
          events: yield* log.read({ userId, limit: 200 })
        }
      })

      return SupportAccess.of({ open })
    })
  )
}
