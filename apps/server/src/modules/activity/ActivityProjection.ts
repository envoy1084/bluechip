// The activity timeline, projected from the event log: a settled intent's trade, a deposit seen arriving (shown once
// reconciliation books it) and a sent withdrawal become items
// (`activity_items`), each once whatever the replays (`ON CONFLICT DO NOTHING` on the event's id). Rebuilding empties
// it and moves the group's cursors back to the start, so the next drain replays every event.
import type { EventEnvelope } from "@bluechip/domain/events/Catalog"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { type Consumer, EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { eventCursors } from "../../platform/eventlog/tables.ts"
import { activityItems } from "./tables.ts"

/** The consumer group the projection reads as: a new name replays the log, filling in the deposits it once skipped. */
export const ACTIVITY_GROUP = "activity.v2"

/** The item an event makes, if it makes one. */
const itemOf = (envelope: EventEnvelope) => {
  const { event } = envelope
  if (envelope.userId === null) return undefined
  switch (event._tag) {
    case "IntentSettled":
      return { kind: "trade" as const, refId: event.tradeId as string }
    case "WithdrawalSent":
      return { kind: "withdrawal" as const, refId: event.transferId as string }
    case "DepositReceived":
      return { kind: "deposit" as const, refId: event.txHash.toLowerCase() }
    default:
      return undefined
  }
}

/** The projection's consumer. */
export const activityConsumer: Consumer = {
  group: ACTIVITY_GROUP,
  types: ["IntentSettled", "WithdrawalSent", "DepositReceived"],
  handle: (envelope: EventEnvelope, tx: Transaction) => {
    const item = itemOf(envelope)
    if (item === undefined) return Effect.void
    return tx.insert(activityItems).values({
      eventId: envelope.id,
      userId: envelope.userId as `user_${string}`,
      kind: item.kind,
      refId: item.refId,
      at: envelope.at
    }).onConflictDoNothing().pipe(Effect.asVoid)
  }
}

/** The activity projection: brought up to date, or rebuilt from the whole log. */
export class ActivityProjection extends Context.Service<ActivityProjection, {
  /** Projects every event not projected yet; how many were read. */
  readonly catchUp: Effect.Effect<number>
  /** Empties the projection and replays the log into it. */
  readonly rebuild: Effect.Effect<number>
}>()("@bluechip/server/ActivityProjection") {
  static readonly layer = Layer.effect(
    ActivityProjection,
    Effect.gen(function*() {
      const db = yield* Database
      const consumers = yield* EventConsumers

      const catchUp = consumers.drain(activityConsumer).pipe(Effect.withSpan("ActivityProjection.catchUp"))
      const rebuild = Effect.gen(function*() {
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.delete(activityItems)
            yield* tx.delete(eventCursors).where(eq(eventCursors.group, ACTIVITY_GROUP))
          })
        ).pipe(Effect.orDie)
        return yield* catchUp
      }).pipe(Effect.withSpan("ActivityProjection.rebuild"))

      return ActivityProjection.of({ catchUp, rebuild })
    })
  )

  /** The projection kept up to date in the background. */
  static readonly consume = EventConsumers.consume(activityConsumer)
}
