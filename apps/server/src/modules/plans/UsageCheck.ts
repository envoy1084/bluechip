// The nightly check of usage: each counter of this month and today against the sum of its usage events, set back to
// the events' total where they differ (the events are the record; a counter is how they're read fast).
import { sql } from "drizzle-orm"
import * as Cron from "effect/Cron"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Database } from "../../platform/db/Database.ts"
import { measuredCron } from "../../platform/engine/Measured.ts"

/** Sets every counter of `periods` to its events' total; how many it corrected. */
export const correctCounters = Effect.fn("UsageCheck.correct")(function*(periods: ReadonlyArray<string>) {
  const db = yield* Database
  const corrected = yield* db.execute<{ user_id: string }>(sql`
    update usage_counters c set total = e.total
    from (
      select user_id, meter, period, sum(quantity) as total from usage_events
      where period in (${sql.join(periods.map((period) => sql`${period}`), sql`, `)})
      group by user_id, meter, period
    ) e
    where c.user_id = e.user_id and c.meter = e.meter and c.period = e.period and c.total <> e.total
    returning c.user_id
  `).pipe(Effect.orDie)
  return corrected.rows.length
})

/** At 02:30 UTC, this month's and yesterday's and today's counters; a run more than an hour late is skipped. */
export const UsageCheck = measuredCron({
  name: "plans.usageCheck",
  cron: Cron.parseUnsafe("30 2 * * *"),
  execute: Effect.gen(function*() {
    const now = yield* DateTime.now
    const iso = DateTime.formatIso(now)
    const yesterday = DateTime.formatIso(DateTime.subtract(now, { days: 1 })).slice(0, 10)
    const corrected = yield* correctCounters([iso.slice(0, 7), iso.slice(0, 10), yesterday])
    yield* Effect.annotateCurrentSpan({ corrected })
  }),
  skipIfOlderThan: Duration.hours(1)
})
