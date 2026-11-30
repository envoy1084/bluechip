import { assert, describe, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { Database } from "../../../../src/platform/db/Database.ts"
import { TestDatabase } from "../../../utils/TestStores.ts"

// Each statement runs as the server's role (`bluechip_app`) inside a transaction of its own, and the error the
// database gives is what's compared: a refusal by permission names the table, the append-only trigger doesn't.
layer(TestDatabase)("the server's database role", (it) => {
  describe("the logs", () => {
    it.effect.each([
      { statement: "update events set type = type where false", table: "events" },
      { statement: "delete from audit_log where false", table: "audit_log" },
      { statement: "truncate usage_events", table: "usage_events" }
    ])("refuses `$statement` by permission", ({ statement, table }) =>
      Effect.gen(function*() {
        const db = yield* Database

        const refused = yield* db.transaction((tx) =>
          Effect.andThen(tx.execute(sql`set local role bluechip_app`), tx.execute(sql.raw(statement)))
        ).pipe(Effect.flip)

        assert.match(String(refused.cause), new RegExp(`permission denied for table ${table}`))
      }))
  })

  describe("the migrations", () => {
    it.effect("reads the latest one, as /health does", () =>
      Effect.gen(function*() {
        const db = yield* Database

        const hash = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.execute(sql`set local role bluechip_app`)
            const result = yield* tx.execute<{ readonly hash: string }>(
              sql`select hash from drizzle.__drizzle_migrations order by created_at desc limit 1`
            )
            return result.rows[0]?.hash
          })
        )

        assert.match(hash ?? "", /^[0-9a-f]{64}$/)
      }))

    it.effect("refuses `delete from drizzle.__drizzle_migrations` by permission", () =>
      Effect.gen(function*() {
        const db = yield* Database

        const refused = yield* db.transaction((tx) =>
          Effect.andThen(
            tx.execute(sql`set local role bluechip_app`),
            tx.execute(sql`delete from drizzle.__drizzle_migrations where false`)
          )
        ).pipe(Effect.flip)

        assert.match(String(refused.cause), /permission denied for table __drizzle_migrations/)
      }))
  })

  describe("bluechip_drop_partition", () => {
    it.effect("this month of the events: refused, it's within its retention", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const now = new Date()
        const month = `${now.getUTCFullYear()}_${String(now.getUTCMonth() + 1).padStart(2, "0")}`

        const refused = yield* db.transaction((tx) =>
          Effect.andThen(
            tx.execute(sql`set local role bluechip_app`),
            tx.execute(sql`select bluechip_drop_partition('events', ${month}, 13)`)
          )
        ).pipe(Effect.flip)

        assert.match(String(refused.cause), new RegExp(`events's ${month} is within its retention`))
      }))

    it.effect("a month of 2020, made then dropped: gone", () =>
      Effect.gen(function*() {
        const db = yield* Database

        const dropped = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.execute(sql`set local role bluechip_app`)
            yield* tx.execute(
              sql`select bluechip_ensure_partition('usage_events', '2020_01', '2020-01-01Z', '2020-02-01Z')`
            )
            const result = yield* tx.execute<{ readonly dropped: boolean }>(
              sql`select bluechip_drop_partition('usage_events', '2020_01', 13) as dropped`
            )
            const left = yield* tx.execute<{ readonly table: string | null }>(
              sql`select to_regclass('usage_events_2020_01')::text as table`
            )
            return [result.rows[0]?.dropped, left.rows[0]?.table]
          })
        )

        assert.deepStrictEqual(dropped, [true, null])
      }))
  })

  describe("bluechip_ensure_partition", () => {
    it.effect("a table that isn't a log: refused", () =>
      Effect.gen(function*() {
        const db = yield* Database

        const refused = yield* db.transaction((tx) =>
          Effect.andThen(
            tx.execute(sql`set local role bluechip_app`),
            tx.execute(sql`select bluechip_ensure_partition('users', '2030_01', '2030-01-01Z', '2030-02-01Z')`)
          )
        ).pipe(Effect.flip)

        assert.match(String(refused.cause), /not a log's month: users 2030_01/)
      }))
  })
})
