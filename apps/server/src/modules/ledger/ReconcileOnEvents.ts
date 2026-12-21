// Reconciliation when an account's money moves: the chain's facts about it (a transfer, a deposit, one of its
// operations, a fact reverted) make it due a minute later, so a burst of them is one check, and `runDue` checks the
// accounts whose time has come, each by one process (`FOR UPDATE SKIP LOCKED`).
import type { UserId } from "@bluechip/domain/Ids"
import { eq, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { Database } from "../../platform/db/Database.ts"
import { type Consumer, EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { users } from "../accounts/tables.ts"
import { Reconciliation } from "./Reconciliation.ts"
import { reconciliationDue } from "./tables.ts"

/** The consumer group that marks accounts due. */
export const RECONCILE_GROUP = "reconcile"

/** How long after its money moves an account is checked. */
export const DEBOUNCE = { minutes: 1 }

/** Marks the event's account due, unless it is already (or its user is gone). */
export const reconcileConsumer: Consumer = {
  group: RECONCILE_GROUP,
  types: ["TransferSeen", "DepositReceived", "UserOperationIncluded", "ChainFactReverted"],
  handle: (envelope, tx) =>
    envelope.userId === null ? Effect.void : Effect.gen(function*() {
      const dueAt = DateTime.formatIso(DateTime.add(yield* DateTime.now, DEBOUNCE))
      yield* tx.insert(reconciliationDue).select(
        tx.select({ userId: users.id, dueAt: sql<string>`${dueAt}::timestamptz`.as("due_at") }).from(users)
          .where(eq(users.id, envelope.userId as `user_${string}`))
      ).onConflictDoNothing()
    })
}

/** The accounts due a check. */
export class ReconcileOnEvents extends Context.Service<ReconcileOnEvents, {
  /** Checks the accounts due by now (at most `limit`, 50 by default), each once; returns whose. */
  readonly runDue: (options?: { readonly limit?: number | undefined }) => Effect.Effect<ReadonlyArray<UserId>>
}>()("@bluechip/server/ReconcileOnEvents") {
  static readonly layer = Layer.effect(
    ReconcileOnEvents,
    Effect.gen(function*() {
      const db = yield* Database
      const reconciliation = yield* Reconciliation

      const runDue = Effect.fn("ReconcileOnEvents.runDue")(
        function*(options: { readonly limit?: number | undefined } = {}) {
          const now = yield* DateTime.now
          const due = yield* db.delete(reconciliationDue).where(inArray(
            reconciliationDue.userId,
            sql`(select ${reconciliationDue.userId} from ${reconciliationDue} where ${reconciliationDue.dueAt} <= ${
              DateTime.formatIso(now)
            } for update skip locked limit ${options.limit ?? 50})`
          )).returning({ userId: reconciliationDue.userId }).pipe(Effect.orDie)
          for (const { userId } of due) {
            const { skipped } = yield* reconciliation.check({ userId: userId as UserId })
            // Left for the next round (money still on its way, or a deposit past the block read): due again.
            if (skipped === 0) continue
            yield* db.insert(reconciliationDue)
              .values({ userId, dueAt: DateTime.add(now, DEBOUNCE) })
              .onConflictDoNothing()
              .pipe(Effect.orDie)
          }
          return due.map((row) => row.userId as UserId)
        }
      )

      return ReconcileOnEvents.of({ runDue })
    })
  )

  /** The consumer and, every 10 seconds, the due checks, for the scope of the layer. */
  static readonly live = Layer.mergeAll(
    EventConsumers.consume(reconcileConsumer),
    Layer.effectDiscard(Effect.gen(function*() {
      const due = yield* ReconcileOnEvents
      yield* due.runDue().pipe(Effect.repeat(Schedule.spaced("10 seconds")), Effect.forkScoped)
    }))
  )
}
