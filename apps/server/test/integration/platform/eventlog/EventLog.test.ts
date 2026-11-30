import { assert, describe, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventContext } from "../../../../src/platform/eventlog/EventContext.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { deposit, newUser, ownedBy } from "../../../fixtures/Events.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(TestEventLog)("EventLog", (it) => {
  describe("append", () => {
    it.effect("lands with the transaction it's in", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const log = yield* EventLog
        const user = newUser()

        const appended = yield* db.transaction((tx) => log.append(tx, deposit(100n), ownedBy(user)))

        assert.deepStrictEqual((yield* log.read({ userId: user, limit: 10 })).map((event) => event.id), [appended.id])
      }))

    it.effect("never lands when its transaction rolls back", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const log = yield* EventLog
        const user = newUser()

        yield* db.transaction((tx) =>
          Effect.andThen(log.append(tx, deposit(100n), ownedBy(user)), Effect.fail("rolled back" as const))
        ).pipe(Effect.flip)

        assert.deepStrictEqual(yield* log.read({ userId: user, limit: 10 }), [])
      }))

    it.effect("carries the work it belongs to", () =>
      Effect.gen(function*() {
        const log = yield* EventLog

        const appended = yield* log.write(deposit(100n), ownedBy(newUser())).pipe(
          Effect.provideService(EventContext, {
            requestId: "request-1",
            correlationId: "run-7",
            causationId: null,
            client: null
          })
        )

        assert.deepStrictEqual([appended.correlationId, appended.causationId], ["run-7", null])
      }))
  })

  describe("read", () => {
    it.effect("a user's events after one, oldest first", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const user = newUser()
        const first = yield* log.write(deposit(1n), ownedBy(user))
        const second = yield* log.write(deposit(2n), ownedBy(user))
        const third = yield* log.write(deposit(3n), ownedBy(user))
        yield* log.write(deposit(4n), ownedBy(newUser()))

        const after = yield* log.read({ userId: user, after: first.id, limit: 10 })

        assert.deepStrictEqual(after.map((event) => event.id), [second.id, third.id])
      }))
  })

  describe("the events table", () => {
    it.effect.each(["update", "delete"] as const)("refuses to %s an event", (change) =>
      Effect.gen(function*() {
        const db = yield* Database
        const log = yield* EventLog
        const event = yield* log.write(deposit(100n), ownedBy(newUser()))

        const refused = yield* db.execute(
          change === "update"
            ? sql`update events set type = 'Changed' where id = ${event.id}`
            : sql`delete from events where id = ${event.id}`
        ).pipe(Effect.flip)

        assert.match(String(refused.cause ?? refused), /events.* is append-only/)
      }))

    it.effect("an event lands in its month's partition", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const log = yield* EventLog
        const event = yield* log.write(deposit(100n), ownedBy(newUser()))

        const rows = yield* db.execute<{ partition: string }>(
          sql`select tableoid::regclass::text as partition from events where id = ${event.id}`
        )

        assert.match(rows.rows[0]!.partition, /^events_\d{4}_\d{2}$/)
      }).pipe(
        // On the real clock: the test clock dates the event 1970, which no month's partition holds.
        Effect.provideService(Clock.Clock, Clock.Clock.defaultValue())
      ))
  })
})
