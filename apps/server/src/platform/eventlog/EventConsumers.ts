// The event log's consumers. A consumer group keeps a cursor per bucket (`event_cursors`); a worker takes a bucket's
// cursor with `FOR UPDATE SKIP LOCKED`, reads the events after it in commit order, handles them and moves the cursor,
// all in one transaction. So every instance of a group shares the buckets, each user's events are handled in order, a
// handler's own writes commit with the cursor (at least once, and once for what it writes in the database), and a
// handler that fails leaves the cursor where it was, to try again. Only transactions every reader can see are read
// (`tx < pg_snapshot_xmin`): an event committed after a later-numbered one is never skipped.
import { EventEnvelope, type EventType } from "@bluechip/domain/events/Catalog"
import type { Address, EventId, UserId } from "@bluechip/domain/Ids"
import { and, asc, eq, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import { Database, type Transaction } from "../db/Database.ts"
import { EventsConsumed, record } from "../telemetry/Metrics.ts"
import { EventContext } from "./EventContext.ts"
import { BUCKETS, WAKE_CHANNEL } from "./EventLog.ts"
import { eventCursors, events } from "./tables.ts"

/** How many events one transaction handles at most. */
export const BATCH = 100

/** How often a consumer looks for events when nothing has woken it: a backstop, since writers wake it through Valkey. */
export const POLL_INTERVAL = "10 seconds"

const START = { lastTx: BigInt(0), lastId: "00000000-0000-0000-0000-000000000000" }

/**
 * A consumer group: its name (its cursors), the event types it handles (others pass it by), and the handler, which runs
 * in the transaction that moves the cursor, with the event as the cause of what it writes.
 */
export interface Consumer<R = never> {
  readonly group: string
  readonly types: ReadonlyArray<EventType> | "all"
  readonly handle: (event: EventEnvelope, tx: Transaction) => Effect.Effect<void, unknown, R>
}

/** Runs consumer groups over the event log. */
export class EventConsumers extends Context.Service<EventConsumers, {
  /** Handles every event `consumer` hasn't, as far as its buckets aren't held by another instance; how many it did. */
  readonly drain: <R>(consumer: Consumer<R>) => Effect.Effect<number, never, R>
  /** Drains `consumer` whenever a writer wakes it, and every `POLL_INTERVAL`, for the scope. */
  readonly run: <R>(consumer: Consumer<R>) => Effect.Effect<never, never, R | Scope.Scope>
}>()("@bluechip/server/EventConsumers") {
  static readonly layer = Layer.effect(
    EventConsumers,
    Effect.gen(function*() {
      const db = yield* Database
      const redis = yield* Redis.Redis

      // One bucket's next batch, in a transaction holding its cursor; 0 when it's held elsewhere or caught up.
      const step = <R>(consumer: Consumer<R>, bucket: number) =>
        db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.insert(eventCursors).values({ group: consumer.group, bucket, ...START }).onConflictDoNothing()
            const [cursor] = yield* tx.select().from(eventCursors)
              .where(and(eq(eventCursors.group, consumer.group), eq(eventCursors.bucket, bucket)))
              .for("update", { skipLocked: true })
            if (cursor === undefined) return 0

            const rows = yield* tx.select().from(events).where(and(
              eq(events.bucket, bucket),
              sql`(${events.tx}, ${events.id}) > (${cursor.lastTx}::bigint, ${cursor.lastId}::uuid)`,
              sql`${events.tx} < pg_snapshot_xmin(pg_current_snapshot())::text::bigint`
            )).orderBy(asc(events.tx), asc(events.id)).limit(BATCH)
            if (rows.length === 0) return 0

            for (const row of rows) {
              if (consumer.types !== "all" && !consumer.types.includes(row.payload._tag)) continue
              const envelope = new EventEnvelope({
                id: row.id as EventId,
                userId: row.userId as UserId | null,
                account: row.account as Address | null,
                event: row.payload,
                causationId: row.causationId as EventId | null,
                correlationId: row.correlationId,
                traceId: row.traceId,
                at: row.at
              })
              yield* consumer.handle(envelope, tx).pipe(
                Effect.provideService(EventContext, {
                  requestId: null,
                  correlationId: envelope.correlationId ?? envelope.id,
                  causationId: envelope.id,
                  client: null
                })
              )
            }

            const last = rows[rows.length - 1]!
            yield* tx.update(eventCursors).set({ lastTx: last.tx, lastId: last.id })
              .where(and(eq(eventCursors.group, consumer.group), eq(eventCursors.bucket, bucket)))
            return rows.length
          })
        ).pipe(
          Effect.tap((handled) =>
            handled === 0 ? Effect.void : record(EventsConsumed, handled, { group: consumer.group, outcome: "ok" })
          ),
          Effect.catchCause((cause) =>
            Effect.as(
              Effect.logWarning("An event consumer failed; its bucket is tried again", cause).pipe(
                Effect.annotateLogs({ group: consumer.group, bucket }),
                Effect.andThen(record(EventsConsumed, 1, { group: consumer.group, outcome: "failed" }))
              ),
              0
            )
          ),
          Effect.withSpan("EventConsumers.step", { attributes: { "consumer.group": consumer.group } })
        )

      // The buckets with events `consumer` hasn't handled, in one statement, so an idle poll opens no transaction per
      // bucket. A bucket with no cursor yet counts from the start.
      const pending = <R>(consumer: Consumer<R>) =>
        db.execute<{ bucket: number }>(sql`
          SELECT b.bucket FROM generate_series(0, ${BUCKETS - 1}) AS b(bucket)
          LEFT JOIN ${eventCursors} c ON c."group" = ${consumer.group} AND c.bucket = b.bucket
          WHERE EXISTS (
            SELECT 1 FROM ${events} e
            WHERE e.bucket = b.bucket
              AND (e.tx, e.id) > (COALESCE(c.last_tx, ${START.lastTx}::bigint), COALESCE(c.last_id, ${START.lastId}::uuid))
              AND e.tx < pg_snapshot_xmin(pg_current_snapshot())::text::bigint
          )
        `).pipe(
          Effect.map((result) => result.rows.map((row) => Number(row.bucket))),
          Effect.catchCause((cause) =>
            Effect.as(
              Effect.logWarning("An event consumer couldn't look for events; it looks again at its next poll", cause)
                .pipe(Effect.annotateLogs({ group: consumer.group })),
              []
            )
          )
        )

      const drain = Effect.fnUntraced(function*<R>(consumer: Consumer<R>) {
        let total = 0
        for (;;) {
          let handled = 0
          for (const bucket of yield* pending(consumer)) handled += yield* step(consumer, bucket)
          total += handled
          if (handled === 0) return total
        }
      })

      const run = Effect.fnUntraced(function*<R>(consumer: Consumer<R>) {
        // Without Valkey, the poll alone.
        const wakes = yield* Effect.option(redis.subscribe(WAKE_CHANNEL))
        const wait = wakes._tag === "Some"
          ? Effect.raceFirst(Effect.asVoid(Queue.take(wakes.value)), Effect.sleep(POLL_INTERVAL)).pipe(
            Effect.andThen(Queue.clear(wakes.value)),
            Effect.catch(() => Effect.sleep(POLL_INTERVAL))
          )
          : Effect.sleep(POLL_INTERVAL)
        return yield* Effect.forever(Effect.andThen(drain(consumer), wait))
      })

      return EventConsumers.of({ drain, run })
    })
  )

  /** Runs `consumer` for the scope of the layer, in the background. */
  static readonly consume = <R>(consumer: Consumer<R>) =>
    Layer.effectDiscard(Effect.gen(function*() {
      const consumers = yield* EventConsumers
      yield* Effect.forkScoped(consumers.run(consumer))
    }))
}
