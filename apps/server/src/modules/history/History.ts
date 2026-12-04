// How long bluechip keeps what it keeps. The logs' months past their retention go to object storage (gzipped JSON
// lines, 100,000 rows a part, with a manifest), are read back and counted, then dropped through the owner's
// `bluechip_drop_partition`. A user's conversations untouched past their plan's chat retention are deleted (with their
// messages, cards and recall entries; memories learned from them keep the memory, without its source). Exports'
// files are deleted once their link has expired.
import type { UserId } from "@bluechip/domain/Ids"
import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { gunzipSync, gzipSync } from "node:zlib"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { HistoryArchived, record } from "../../platform/telemetry/Metrics.ts"
import { conversations } from "../assistant/tables.ts"
import { exports } from "../exports/tables.ts"
import { Entitlements } from "../plans/Entitlements.ts"

/** How many months each log stays in Postgres; the archive keeps them for good. */
export const RETENTION_MONTHS = { events: 13, audit_log: 13, chain_events: 13, usage_events: 25 } as const

/** Rows in one archive part. */
export const PART_ROWS = 100_000

type Log = keyof typeof RETENTION_MONTHS

/** Where a log's month is archived. */
export const archiveKey = (log: Log, suffix: string, file: string) => `archive/${log}/${suffix}/${file}`

/** What one month's archive holds, written last: a month with a manifest is whole. */
interface Manifest {
  readonly log: Log
  readonly month: string
  readonly rows: number
  readonly parts: ReadonlyArray<{ readonly key: string; readonly rows: number }>
}

/** The retention of everything bluechip keeps. */
export class History extends Context.Service<History, {
  /** Archives and drops each log's months past their retention as of `now`; the months dropped. */
  readonly archive: (now: DateTime.Utc) => Effect.Effect<ReadonlyArray<string>>
  /** Deletes conversations untouched past their owner's chat retention (one user's, or everyone's); how many. */
  readonly forgetChats: (now: DateTime.Utc, options?: { readonly userId?: UserId | undefined }) => Effect.Effect<number>
  /** Deletes the files of exports whose link expired before `now`; how many. */
  readonly forgetExports: (now: DateTime.Utc) => Effect.Effect<number>
}>()("@bluechip/server/History") {
  static readonly layer = Layer.effect(
    History,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const entitlements = yield* Entitlements

      // The month's rows, part by part, each read back before the next: its lines counted, so a part that didn't
      // land whole stops the month before anything is dropped.
      const archiveMonth = Effect.fnUntraced(function*(log: Log, suffix: string) {
        const table = `${log}_${suffix}`
        const parts: Array<{ readonly key: string; readonly rows: number }> = []
        let after: string | null = null
        for (;;) {
          const page: { readonly rows: ReadonlyArray<{ readonly id: string; readonly line: string }> } = yield* db
            .execute<{ readonly id: string; readonly line: string }>(sql.raw(
              `select id::text as id, to_jsonb(p)::text as line from "${table}" p` +
                (after === null ? "" : ` where id > '${after}'`) +
                ` order by id limit ${PART_ROWS}`
            ))
          if (page.rows.length === 0) break

          const key = archiveKey(log, suffix, `part-${String(parts.length + 1).padStart(5, "0")}.jsonl.gz`)
          const body = gzipSync(Buffer.from(page.rows.map((row) => row.line).join("\n") + "\n"))
          yield* storage.put(key, { body, contentType: "application/gzip" })
          const stored = yield* storage.get(key)
          const lines = Option.isNone(stored) ?
            0 :
            gunzipSync(stored.value.body).toString().split("\n").filter((line) => line !== "").length
          if (lines !== page.rows.length) {
            return yield* Effect.die(new Error(`${key}: ${lines} rows read back, ${page.rows.length} written`))
          }

          parts.push({ key, rows: page.rows.length })
          after = page.rows[page.rows.length - 1]!.id
          if (page.rows.length < PART_ROWS) break
        }

        const counted = yield* db.execute<{ readonly n: number }>(sql.raw(`select count(*)::int as n from "${table}"`))
        const rows = parts.reduce((sum, part) => sum + part.rows, 0)
        if (counted.rows[0]?.n !== rows) {
          return yield* Effect.die(new Error(`${table}: ${rows} rows archived, ${counted.rows[0]?.n} in Postgres`))
        }
        const manifest: Manifest = { log, month: suffix, rows, parts }
        yield* storage.put(archiveKey(log, suffix, "manifest.json"), {
          body: Buffer.from(JSON.stringify(manifest)),
          contentType: "application/json"
        })
        yield* db.execute(sql`select bluechip_drop_partition(${log}, ${suffix}, ${RETENTION_MONTHS[log]})`)
        yield* record(HistoryArchived, rows, { log })
      })

      const archive = Effect.fn("History.archive")(function*(now: DateTime.Utc) {
        const dropped: Array<string> = []
        for (const log of Object.keys(RETENTION_MONTHS) as Array<Log>) {
          const keptFrom = DateTime.startOf(DateTime.subtract(now, { months: RETENTION_MONTHS[log] }), "month")
          const months = yield* db.execute<{ readonly name: string }>(sql`
            select child.relname as name from pg_inherits
            join pg_class parent on parent.oid = pg_inherits.inhparent
            join pg_class child on child.oid = pg_inherits.inhrelid
            where parent.relname = ${log}`)
          for (const { name } of months.rows) {
            const suffix = name.slice(log.length + 1)
            if (!/^\d{4}_\d{2}$/.test(suffix)) continue
            const [year, month] = suffix.split("_").map(Number)
            if (Date.UTC(year!, month! - 1) >= DateTime.toEpochMillis(keptFrom)) continue

            yield* archiveMonth(log, suffix)
            dropped.push(name)
          }
        }
        return dropped
      }, Effect.orDie)

      const forgetChats = Effect.fn("History.forgetChats")(function*(
        now: DateTime.Utc,
        options: { readonly userId?: UserId | undefined } = {}
      ) {
        // The shortest retention any plan has, so only conversations some plan lets go of are read.
        const oldest = yield* db.selectDistinct({ userId: conversations.userId }).from(conversations).where(and(
          lt(conversations.updatedAt, DateTime.subtract(now, { days: 1 })),
          options.userId === undefined ? undefined : eq(conversations.userId, options.userId as `user_${string}`)
        ))
        let forgotten = 0
        for (const { userId } of oldest) {
          // A paid plan that ended lately still keeps its chats, so paying again within the grace loses none.
          const days = yield* entitlements.keptLimitOf(userId as UserId, "history.chatRetentionDays")
          if (!Number.isFinite(days)) continue
          const deleted = yield* db.delete(conversations).where(and(
            eq(conversations.userId, userId),
            lt(conversations.updatedAt, DateTime.subtract(now, { days }))
          )).returning({ id: conversations.id })
          forgotten += deleted.length
        }
        return forgotten
      }, Effect.orDie)

      const forgetExports = Effect.fn("History.forgetExports")(function*(now: DateTime.Utc) {
        const expired = yield* db.select({ id: exports.id, objectKey: exports.objectKey }).from(exports)
          .where(and(isNotNull(exports.objectKey), lt(exports.expiresAt, now)))
        for (const row of expired) yield* storage.delete(row.objectKey!)
        if (expired.length > 0) {
          yield* db.update(exports).set({ objectKey: null })
            .where(inArray(exports.id, expired.map((row) => row.id)))
        }
        return expired.length
      }, Effect.orDie)

      return History.of({ archive, forgetChats, forgetExports })
    })
  )
}
