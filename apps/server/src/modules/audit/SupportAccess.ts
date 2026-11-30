// Support's access to a user's history: read-only, and every opening recorded in that user's audit log with the
// reason given (`support.view`). Support never acts as the user.
import type { CurrentAdmin } from "@bluechip/domain/Auth"
import type { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { AuditLog } from "./AuditLog.ts"

/** Read-only views of a user's history, for support. */
export class SupportAccess extends Context.Service<SupportAccess, {
  /**
   * Opens `userId`'s history for `admin`, recording why and in which role (support, or an admin): their latest audit
   * entries and events.
   */
  readonly open: (admin: CurrentAdmin["Service"], userId: UserId, reason: string) => Effect.Effect<{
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

      const open = Effect.fn("SupportAccess.open")(function*(
        admin: CurrentAdmin["Service"],
        userId: UserId,
        reason: string
      ) {
        yield* audit.record(db, {
          userId,
          actor: admin.role,
          actorId: admin.id,
          via: "admin",
          action: "support.view",
          target: { type: "user", id: userId },
          outcome: "allowed",
          reason,
          summary: admin.role === "support" ?
            "Support opened this account's history." :
            "An admin opened this account's history."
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
