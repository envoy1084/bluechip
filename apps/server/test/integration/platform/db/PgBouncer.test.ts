import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { typeid } from "typeid-js"
import { Database } from "../../../../src/platform/db/Database.ts"
import { jobRuns } from "../../../../src/platform/engine/tables.ts"
import { TestDatabase } from "../../../utils/TestStores.ts"

// The app's database through PgBouncer in transaction mode: a transaction holds one server connection throughout, and
// statements prepared on one connection don't break on another.
layer(TestDatabase)("Database through PgBouncer", (it) => {
  const run = (id: `job_${string}`) => ({
    id,
    task: "pgbouncer.test",
    status: "succeeded" as const,
    startedAt: DateTime.makeUnsafe("2026-11-30T12:00:00Z"),
    finishedAt: DateTime.makeUnsafe("2026-11-30T12:00:01Z"),
    detail: {}
  })

  describe("transaction", () => {
    it.effect("its writes are there once it commits", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const id = typeid("job").toString() as `job_${string}`

        yield* db.transaction((tx) => tx.insert(jobRuns).values(run(id)))

        const rows = yield* db.select({ id: jobRuns.id }).from(jobRuns).where(eq(jobRuns.id, id))
        assert.deepStrictEqual(rows, [{ id }])
      }))

    it.effect("its writes are gone once it fails", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const id = typeid("job").toString() as `job_${string}`

        yield* db.transaction((tx) =>
          Effect.andThen(tx.insert(jobRuns).values(run(id)), Effect.fail("rolled back" as const))
        ).pipe(Effect.flip)

        const rows = yield* db.select({ id: jobRuns.id }).from(jobRuns).where(eq(jobRuns.id, id))
        assert.deepStrictEqual(rows, [])
      }))
  })

  it.effect("the same statement, many times at once, across the pool's connections", () =>
    Effect.gen(function*() {
      const db = yield* Database

      const counts = yield* Effect.forEach(
        Array.from({ length: 40 }, () => typeid("job").toString() as `job_${string}`),
        (id) =>
          Effect.map(db.select({ id: jobRuns.id }).from(jobRuns).where(eq(jobRuns.id, id)), (rows) => rows.length),
        { concurrency: 20 }
      )

      assert.deepStrictEqual(new Set(counts), new Set([0]))
    }))
})
