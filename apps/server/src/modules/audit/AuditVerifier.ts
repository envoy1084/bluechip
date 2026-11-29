// The audit log's daily check: every user's chain walked from its first entry (`firstBreak`), by one runner of the
// `singletons` group, users a page at a time. A break (an entry edited, deleted or inserted after the fact) is logged as
// an error with the user and the entry's place, and counted, for an alert.
import { firstBreak } from "@bluechip/domain/audit/Audit"
import type { UserId } from "@bluechip/domain/Ids"
import { asc, gt } from "drizzle-orm"
import * as ClusterCron from "effect/cluster/ClusterCron"
import * as Context from "effect/Context"
import * as Cron from "effect/Cron"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { AuditLog } from "./AuditLog.ts"
import { auditHeads } from "./tables.ts"

/** A user whose chain breaks, and where. */
export interface ChainBreak {
  readonly userId: UserId
  readonly at: number
}

/** Verifies the audit log's chains. */
export class AuditVerifier extends Context.Service<AuditVerifier, {
  /** Where `userId`'s chain first breaks (an entry's position, from 0), or `null` when it holds. */
  readonly verify: (userId: UserId) => Effect.Effect<number | null>
  /** Every user's chain: the breaks found. */
  readonly verifyAll: Effect.Effect<ReadonlyArray<ChainBreak>>
}>()("@bluechip/server/AuditVerifier") {
  static readonly layer = Layer.effect(
    AuditVerifier,
    Effect.gen(function*() {
      const db = yield* Database
      const audit = yield* AuditLog

      const verify = Effect.fn("AuditVerifier.verify")(function*(userId: UserId) {
        return yield* firstBreak(yield* audit.chain(userId))
      })

      const verifyAll = Effect.gen(function*() {
        const breaks: Array<ChainBreak> = []
        let after: string | undefined
        for (;;) {
          const heads = yield* db.select({ userId: auditHeads.userId }).from(auditHeads)
            .where(after === undefined ? undefined : gt(auditHeads.userId, after as `user_${string}`))
            .orderBy(asc(auditHeads.userId)).limit(500).pipe(Effect.orDie)
          if (heads.length === 0) return breaks
          for (const { userId } of heads) {
            const at = yield* verify(userId as UserId)
            if (at === null) continue
            breaks.push({ userId: userId as UserId, at })
            yield* Effect.logError("An audit chain is broken", { userId, at })
          }
          after = heads[heads.length - 1]!.userId
        }
      }).pipe(Effect.withSpan("AuditVerifier.verifyAll"))

      return AuditVerifier.of({ verify, verifyAll })
    })
  )

  /** Every day at 04:30 UTC. */
  static readonly cron = ClusterCron.make({
    name: "audit.verify",
    cron: Cron.parseUnsafe("30 4 * * *"),
    execute: Effect.gen(function*() {
      const verifier = yield* AuditVerifier
      yield* verifier.verifyAll
    }),
    shardGroup: "singletons"
  })
}
