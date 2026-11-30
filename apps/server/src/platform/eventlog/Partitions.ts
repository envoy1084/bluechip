// The months of the logs: `events`, `audit_log` and `chain_events` are partitioned by month, each month a table of its
// own, so old months can be archived whole. A daily cron makes the next months' partitions ahead of time; a row whose
// month has none yet lands in the default partition rather than failing.
import { sql } from "drizzle-orm"
import * as ClusterCron from "effect/cluster/ClusterCron"
import * as Context from "effect/Context"
import * as Cron from "effect/Cron"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../db/Database.ts"

/** The tables partitioned by month. */
export const PARTITIONED = ["events", "audit_log", "chain_events", "usage_events"] as const

/** How many months ahead are made. */
export const MONTHS_AHEAD = 2

/** A month's partition: its name's suffix (`2026_11`) and its bounds, the first instant of it and of the next. */
export interface Month {
  readonly suffix: string
  readonly from: string
  readonly to: string
}

/** The month `now` is in and the `ahead` after it, in UTC. */
export const monthsFrom = (now: DateTime.Utc, ahead: number): ReadonlyArray<Month> => {
  const start = DateTime.startOf(now, "month")
  return Array.from({ length: ahead + 1 }, (_, index) => {
    const from = DateTime.add(start, { months: index })
    const to = DateTime.add(start, { months: index + 1 })
    const parts = DateTime.toPartsUtc(from)
    return {
      suffix: `${parts.year}_${String(parts.month).padStart(2, "0")}`,
      from: DateTime.formatIso(from),
      to: DateTime.formatIso(to)
    }
  })
}

const ensurePartitions = Effect.gen(function*() {
  const partitions = yield* EventPartitions
  yield* partitions.ensure
})

/** The logs' monthly partitions. */
export class EventPartitions extends Context.Service<EventPartitions, {
  /** Makes this month's partitions and the next `MONTHS_AHEAD`' that don't exist yet. */
  readonly ensure: Effect.Effect<void>
}>()("@bluechip/server/EventPartitions") {
  static readonly layer = Layer.effect(
    EventPartitions,
    Effect.gen(function*() {
      const db = yield* Database

      const ensure = Effect.gen(function*() {
        for (const month of monthsFrom(yield* DateTime.now, MONTHS_AHEAD)) {
          for (const table of PARTITIONED) {
            // As the owner, through the migration's function: the server's role can't create tables.
            yield* db.execute(
              sql`select bluechip_ensure_partition(${table}, ${month.suffix}, ${month.from}::timestamptz, ${month.to}::timestamptz)`
            ).pipe(
              // A month whose rows already sit in the default partition can't be made: they stay there.
              Effect.catch((error) =>
                Effect.logWarning(`Couldn't make ${table}'s partition for ${month.suffix}`, error)
              )
            )
          }
        }
      }).pipe(Effect.withSpan("EventPartitions.ensure"))

      return EventPartitions.of({ ensure })
    })
  )

  /** The partitions made at start, and every day after, by one runner of the `singletons` group. */
  static readonly cron = Layer.mergeAll(
    Layer.effectDiscard(ensurePartitions),
    ClusterCron.make({
      name: "eventlog.partitions",
      cron: Cron.parseUnsafe("15 3 * * *"),
      execute: ensurePartitions,
      shardGroup: "singletons"
    })
  )
}
