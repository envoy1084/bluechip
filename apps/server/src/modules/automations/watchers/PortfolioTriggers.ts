// Portfolio automations re-checked when an account's money moves: the facts about it (a fill, a deposit, a transfer
// seen, a withdrawal, a fact reverted) make it due a few seconds later, so a burst is one check, and `runDue` checks
// the accounts whose time has come, each by one process (`FOR UPDATE SKIP LOCKED`). Prices move portfolios too: the
// watcher's sweep (`PortfolioWatcher.watch`) still checks everyone, every five minutes.
import type { UserId } from "@bluechip/domain/Ids"
import { eq, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { Database } from "../../../platform/db/Database.ts"
import { type Consumer, EventConsumers } from "../../../platform/eventlog/EventConsumers.ts"
import { users } from "../../accounts/tables.ts"
import { portfolioDue } from "../tables.ts"
import { PortfolioWatcher } from "./PortfolioWatcher.ts"

/** How long after its money moves an account's portfolio automations are checked. */
export const PORTFOLIO_DEBOUNCE = { seconds: 5 }

/** Marks the event's account due, unless it is already (or its user is gone). */
export const portfolioConsumer: Consumer = {
  group: "portfolioTriggers",
  types: ["IntentSettled", "DepositReceived", "TransferSeen", "WithdrawalSent", "ChainFactReverted"],
  handle: (envelope, tx) =>
    envelope.userId === null ? Effect.void : Effect.gen(function*() {
      const dueAt = DateTime.formatIso(DateTime.add(yield* DateTime.now, PORTFOLIO_DEBOUNCE))
      yield* tx.insert(portfolioDue).select(
        tx.select({ userId: users.id, dueAt: sql<string>`${dueAt}::timestamptz`.as("due_at") }).from(users)
          .where(eq(users.id, envelope.userId as `user_${string}`))
      ).onConflictDoNothing()
    })
}

/** Accounts due a portfolio check. */
export class PortfolioTriggers extends Context.Service<PortfolioTriggers, {
  /** Checks the accounts due by now (at most `limit`, 50 by default), each once; returns whose. */
  readonly runDue: (options?: { readonly limit?: number | undefined }) => Effect.Effect<ReadonlyArray<UserId>>
}>()("@bluechip/server/PortfolioTriggers") {
  static readonly layer = Layer.effect(
    PortfolioTriggers,
    Effect.gen(function*() {
      const db = yield* Database
      const watcher = yield* PortfolioWatcher

      const runDue = Effect.fn("PortfolioTriggers.runDue")(function*(
        options: { readonly limit?: number | undefined } = {}
      ) {
        const now = yield* DateTime.now
        const due = yield* db.delete(portfolioDue).where(inArray(
          portfolioDue.userId,
          sql`(select ${portfolioDue.userId} from ${portfolioDue} where ${portfolioDue.dueAt} <= ${
            DateTime.formatIso(now)
          } for update skip locked limit ${options.limit ?? 50})`
        )).returning({ userId: portfolioDue.userId }).pipe(Effect.orDie)
        for (const { userId } of due) yield* watcher.check({ userId: userId as UserId })
        return due.map((row) => row.userId as UserId)
      })

      return PortfolioTriggers.of({ runDue })
    })
  )

  /** The consumer and, every 5 seconds, the due checks, for the scope of the layer. */
  static readonly live = Layer.mergeAll(
    EventConsumers.consume(portfolioConsumer),
    Layer.effectDiscard(Effect.gen(function*() {
      const triggers = yield* PortfolioTriggers
      // A failed check (the database away a moment) is logged; the next one comes five seconds later all the same.
      yield* triggers.runDue().pipe(
        Effect.catchCause((cause) => Effect.logWarning("Portfolio triggers failed", cause)),
        Effect.repeat(Schedule.spaced("5 seconds")),
        Effect.forkScoped
      )
    }))
  )
}
