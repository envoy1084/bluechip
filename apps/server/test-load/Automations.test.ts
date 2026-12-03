// The automations' queries at the scale v1 plans for: 300,000 automations of 3,000 users, 1% of them watching
// Nvidia, and 10,000 schedules due in the same minute (the open). The rows are copied from one automation made
// through the API, inside a transaction that's rolled back, so the shared test database never holds them. Each
// query's time is logged, and held to its budget.
import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { DEFAULT_SETTINGS } from "@bluechip/domain/automations/Settings"
import { assert, describe, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import { fromString, toUUID } from "typeid-js"
import { Automations } from "../src/modules/automations/Automations.ts"
import { Database } from "../src/platform/db/Database.ts"
import { TestServer } from "../test/utils/TestServer.ts"
import { TestUsers } from "../test/utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_load_automations"))), {
  excludeTestServices: true, // Timings are on the real clock.
  timeout: "300 seconds"
})("automations at scale", (it) => {
  describe("300,000 automations, 10,000 due at once", () => {
    it.effect("a price tick reads its stock's within 250 ms, and the open's are claimed within 10 s", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const automations = yield* Automations
        const user = yield* (yield* TestUsers).make
        const template = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({
              name: "Nvidia above $200",
              agentId: null,
              trigger: {
                type: "priceCross",
                config: { symbol: "NVDA", level: BigInt("200000000000"), direction: "above" }
              },
              conditions: [],
              action: { type: "notify", config: { message: "Nvidia is up." } },
              settings: DEFAULT_SETTINGS
            } as never)
          }
        })
        const columns = yield* db.execute<{ readonly name: string }>(sql`
          select column_name as name from information_schema.columns
          where table_name = 'automations' and table_schema = 'public' order by ordinal_position`)
        const userColumns = yield* db.execute<{ readonly name: string }>(sql`
          select column_name as name from information_schema.columns
          where table_name = 'users' and table_schema = 'public' order by ordinal_position`)
        const now = yield* DateTime.now
        const templateUuid = toUUID(fromString(template.id, "automation"))

        const timings = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            // 3,000 users, each with 100 automations: 1 in 100 watches Nvidia, 1 in 30 is a schedule due now.
            const userCopy = userColumns.rows.map(({ name }) => name === "id" ? "gen_random_uuid()" : `"${name}"`)
            yield* tx.execute(sql.raw(`
              insert into users (${userColumns.rows.map(({ name }) => `"${name}"`).join(", ")})
              select ${userCopy.join(", ")} from users, generate_series(1, 3000)
              where id = (select user_id from automations where id = '${templateUuid}'::uuid)
            `))
            const copy = columns.rows.map(({ name }) => {
              switch (name) {
                case "id":
                  return "gen_random_uuid()"
                case "user_id":
                  return "u.id"
                case "request_key":
                  return "gen_random_uuid()::text"
                case "trigger_symbols":
                  return "case when n % 100 = 0 then array['NVDA'] else array['AAPL'] end"
                case "next_run_at":
                  return `case when (u.r * 100 + n) % 30 = 0 then '${
                    DateTime.formatIso(now)
                  }'::timestamptz - interval '1 minute' ` +
                    `else null end`
                default:
                  return `a."${name}"`
              }
            })
            yield* tx.execute(sql.raw(`
              insert into automations (${columns.rows.map(({ name }) => `"${name}"`).join(", ")})
              select ${copy.join(", ")}
              from automations a, (select id, row_number() over () as r from users order by created_at desc limit 3000) u,
                generate_series(1, 100) n
              where a.id = '${templateUuid}'::uuid
            `))
            yield* tx.execute(sql`analyze automations`)

            const [tick, watched] = yield* Effect.timed(automations.watched("price", undefined, ["NVDA"]))
            const [open, claimed] = yield* Effect.timed(
              Effect.gen(function*() {
                let total = 0
                for (;;) {
                  const batch = yield* automations.claimDue(now, () => Effect.void, { limit: 1000 })
                  total += batch.length
                  if (batch.length < 1000) return total
                }
              })
            )
            return { tick, watched: watched.length, open, claimed }
          }).pipe(
            // Rolled back: the measurements are what's kept.
            Effect.flatMap((measured) => Effect.fail({ _tag: "Measured" as const, measured }))
          )
        ).pipe(Effect.exit)

        const measured = Exit.isFailure(timings) && timings.cause.reasons[0]?._tag === "Fail" ?
          (timings.cause.reasons[0].error as {
            readonly measured: {
              readonly tick: Duration.Duration
              readonly watched: number
              readonly open: Duration.Duration
              readonly claimed: number
            }
          }).measured :
          undefined
        if (measured === undefined) return yield* Effect.die(timings)
        // The numbers the progress notes record.
        yield* Console.log(
          `automations at scale: tick ${Duration.toMillis(measured.tick)} ms (${measured.watched} watched), ` +
            `open ${Duration.toMillis(measured.open)} ms (${measured.claimed} claimed)`
        )

        assert.deepStrictEqual(
          [Duration.toMillis(measured.tick) < 250, Duration.toMillis(measured.open) < 10_000],
          [true, true]
        )
      }))
  })
})
