// The event log: everything that happens, written once, append-only, in the transaction of the change it tells
// (`append`), so an event is there exactly when its change is. Its envelope comes from the work it belongs to
// (`EventContext`) and the current trace. Consumers read it in commit order (`EventConsumers`); a wake-up on Valkey
// after commit tells them there's more (`wake`, held until the commit when called inside a transaction), and they poll
// every few seconds besides.
import { type DomainEvent, EventEnvelope, type EventType } from "@bluechip/domain/events/Catalog"
import type { Address, EventId, UserId } from "@bluechip/domain/Ids"
import { and, asc, eq, gt, inArray, type SQL } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as SqlClient from "effect/sql/SqlClient"
import { createHash } from "node:crypto"
import { typeid } from "typeid-js"
import { Database, type Executor } from "../db/Database.ts"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"
import { currentTraceId, EventContext } from "./EventContext.ts"
import { events } from "./tables.ts"

/** How many partitions of users consumers share: each bucket is read in order by one consumer at a time. */
export const BUCKETS = 64

/** The channel a writer wakes consumers on after it commits. */
export const WAKE_CHANNEL = `${VALKEY_PREFIX}events:wake`

/** A user's bucket: the same for all their events, so a consumer reads each user's events in order. */
export const bucketOf = (userId: UserId | null): number =>
  userId === null ? 0 : createHash("sha256").update(userId).digest().readUInt16BE(0) % BUCKETS

/** The event log. */
export class EventLog extends Context.Service<EventLog, {
  /**
   * Appends `event` for `owner` (a user and their account, or neither for bluechip's own) in `tx`: the caller's
   * transaction, so it lands with the change it tells, or never.
   */
  readonly append: (
    tx: Executor,
    event: DomainEvent,
    owner: { readonly userId: UserId | null; readonly account: Address | null }
  ) => Effect.Effect<EventEnvelope>
  /** Appends `event` on its own, then wakes the consumers. */
  readonly write: (
    event: DomainEvent,
    owner: { readonly userId: UserId | null; readonly account: Address | null }
  ) => Effect.Effect<EventEnvelope>
  /**
   * Tells the consumers there are new events: at once, or inside a transaction (an outer one a caller holds) once it
   * commits, so they never wake to events they can't read yet.
   */
  readonly wake: Effect.Effect<void>
  /** A user's events after `after` (an event id), oldest first, at most `limit`, of `types` if given. */
  readonly read: (query: {
    readonly userId: UserId
    readonly after?: EventId | undefined
    readonly types?: ReadonlyArray<EventType> | undefined
    readonly limit: number
  }) => Effect.Effect<ReadonlyArray<EventEnvelope>>
}>()("@bluechip/server/EventLog") {
  static readonly layer = Layer.effect(
    EventLog,
    Effect.gen(function*() {
      const db = yield* Database
      const sql = yield* SqlClient.SqlClient
      const redis = yield* Redis.Redis

      const append = Effect.fn("EventLog.append")(function*(
        tx: Executor,
        event: DomainEvent,
        owner: { readonly userId: UserId | null; readonly account: Address | null }
      ) {
        const work = yield* EventContext
        const envelope = new EventEnvelope({
          id: typeid("event").toUUID() as EventId,
          userId: owner.userId,
          account: owner.account,
          event,
          causationId: work.causationId,
          correlationId: work.correlationId,
          traceId: yield* currentTraceId,
          at: yield* DateTime.now
        })
        yield* tx.insert(events).values({
          id: envelope.id,
          type: event._tag,
          userId: owner.userId as `user_${string}` | null,
          account: owner.account,
          bucket: bucketOf(owner.userId),
          payload: event,
          causationId: envelope.causationId,
          correlationId: envelope.correlationId,
          traceId: envelope.traceId,
          at: envelope.at
        }).pipe(Effect.orDie)
        yield* Effect.annotateCurrentSpan("event.type", event._tag)
        return envelope
      })

      const wake = sql.afterCommit(
        redis.send("PUBLISH", WAKE_CHANNEL, "1").pipe(
          Effect.catch((error) => Effect.logWarning("Couldn't wake the event log's consumers", error)),
          Effect.asVoid
        )
      )

      const read = Effect.fn("EventLog.read")(function*(query: {
        readonly userId: UserId
        readonly after?: EventId | undefined
        readonly types?: ReadonlyArray<EventType> | undefined
        readonly limit: number
      }) {
        const conditions: Array<SQL | undefined> = [
          eq(events.userId, query.userId as `user_${string}`),
          query.after === undefined ? undefined : gt(events.id, query.after),
          query.types === undefined ? undefined : inArray(events.type, [...query.types])
        ]
        const rows = yield* db.select().from(events).where(and(...conditions)).orderBy(asc(events.id))
          .limit(query.limit).pipe(Effect.orDie)
        return rows.map((row) =>
          new EventEnvelope({
            id: row.id as EventId,
            userId: query.userId,
            account: row.account as Address | null,
            event: row.payload,
            causationId: row.causationId as EventId | null,
            correlationId: row.correlationId,
            traceId: row.traceId,
            at: row.at
          })
        )
      })

      return EventLog.of({
        append,
        write: (event, owner) => Effect.tap(append(db, event, owner), () => wake),
        wake,
        read
      })
    })
  )
}
