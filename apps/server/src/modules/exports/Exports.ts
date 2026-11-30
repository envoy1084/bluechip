// Exports of a user's history (trades with their costs, deposits and withdrawals, realised profit for a tax year, the
// audit log), as CSV or JSON: counted against the month's `exports.perMonth` (one per request id), built at once into
// object storage, and downloadable through a signed link for 7 days.
import { type LimitReached, NotFound } from "@bluechip/domain/Errors"
import {
  Export,
  type ExportFormat as ExportFormats,
  type ExportKind as ExportKinds
} from "@bluechip/domain/exports/Export"
import type { ExportId, UserId } from "@bluechip/domain/Ids"
import { and, asc, desc, eq, gte, lt } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { count, ExportsCreated } from "../../platform/telemetry/Metrics.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { transfers } from "../funding/tables.ts"
import { lotClosings } from "../ledger/tables.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { trades } from "../trading/tables.ts"
import { exports } from "./tables.ts"

const KEEP_SECONDS = 7 * 24 * 60 * 60

type ExportKind = typeof ExportKinds.Type
type ExportFormat = typeof ExportFormats.Type

// Rows as CSV: a header of the first row's keys, then each row's values, quoted where they need it.
const csvOf = (rows: ReadonlyArray<Record<string, unknown>>): string => {
  if (rows.length === 0) return ""
  const keys = Object.keys(rows[0]!)
  const cell = (value: unknown) => {
    const text = value === null || value === undefined
      ? ""
      : typeof value === "object"
      ? JSON.stringify(value)
      : String(value)
    return /[",\n]/.test(text) ? `"${text.replaceAll("\"", "\"\"")}"` : text
  }
  return [keys.join(","), ...rows.map((row) => keys.map((key) => cell(row[key])).join(","))].join("\n") + "\n"
}

const plain = (value: unknown): unknown =>
  typeof value === "bigint" ? value.toString() : DateTime.isDateTime(value) ? DateTime.formatIso(value) : value

/** Exports of a user's history. */
export class Exports extends Context.Service<Exports, {
  readonly create: (userId: UserId, request: {
    readonly requestId: string
    readonly kind: ExportKind
    readonly format: ExportFormat
    readonly taxYear: number | null
  }) => Effect.Effect<Export, LimitReached>
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Export>>
  readonly find: (userId: UserId, id: ExportId) => Effect.Effect<Export, NotFound>
}>()("@bluechip/server/Exports") {
  static readonly layer = Layer.effect(
    Exports,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const audit = yield* AuditLog
      const entitlements = yield* Entitlements
      const analytics = yield* Analytics

      const toExport = Effect.fnUntraced(function*(row: typeof exports.$inferSelect) {
        const now = yield* DateTime.now
        const live = row.status === "ready" && row.objectKey !== null && row.expiresAt !== null &&
          DateTime.isGreaterThan(row.expiresAt, now)
        const url = live
          ? yield* storage.signedUrl(row.objectKey!, KEEP_SECONDS).pipe(Effect.orElseSucceed(() => null))
          : null
        return new Export({
          id: row.id as ExportId,
          kind: row.kind,
          format: row.format,
          taxYear: row.taxYear,
          status: row.status,
          url,
          expiresAt: row.expiresAt,
          createdAt: row.createdAt
        })
      })

      const rowsOf = Effect.fnUntraced(function*(userId: UserId, kind: ExportKind, taxYear: number | null) {
        const user = userId as `user_${string}`
        switch (kind) {
          case "trades":
            return yield* db.select().from(trades).where(eq(trades.userId, user)).orderBy(asc(trades.createdAt))
          case "transfers":
            return yield* db.select().from(transfers).where(eq(transfers.userId, user)).orderBy(
              asc(transfers.createdAt)
            )
          case "realisedPnl": {
            const year = taxYear ?? new Date().getUTCFullYear()
            return yield* db.select().from(lotClosings).where(and(
              eq(lotClosings.userId, user),
              gte(lotClosings.closedAt, DateTime.makeUnsafe(Date.UTC(year, 0, 1))),
              lt(lotClosings.closedAt, DateTime.makeUnsafe(Date.UTC(year + 1, 0, 1)))
            )).orderBy(asc(lotClosings.closedAt))
          }
          case "audit":
            return (yield* audit.export(userId, {})).map((entry) => ({ ...entry }))
        }
      })

      const create = Effect.fn("Exports.create")(function*(userId: UserId, request: {
        readonly requestId: string
        readonly kind: ExportKind
        readonly format: ExportFormat
        readonly taxYear: number | null
      }) {
        const [existing] = yield* db.select().from(exports).where(and(
          eq(exports.userId, userId as `user_${string}`),
          eq(exports.requestId, request.requestId)
        )).pipe(Effect.orDie)
        if (existing !== undefined) return yield* toExport(existing)

        yield* entitlements.consume(userId, "exports", 1, { fact: request.requestId })
        const now = yield* DateTime.now
        const id = typeid("export").toString() as `export_${string}`
        const rows = (yield* rowsOf(userId, request.kind, request.taxYear).pipe(Effect.orDie)).map((row) =>
          Object.fromEntries(Object.entries(row as Record<string, unknown>).map(([key, value]) => [key, plain(value)]))
        )
        const objectKey = `exports/${userId}/${id}.${request.format}`
        const built = yield* storage.put(objectKey, {
          body: new TextEncoder().encode(request.format === "csv" ? csvOf(rows) : JSON.stringify(rows)),
          contentType: request.format === "csv" ? "text/csv" : "application/json"
        }).pipe(Effect.as(true), Effect.orElseSucceed(() => false))

        const [row] = yield* db.insert(exports).values({
          id,
          userId: userId as `user_${string}`,
          requestId: request.requestId,
          kind: request.kind,
          format: request.format,
          taxYear: request.taxYear,
          status: built ? "ready" : "failed",
          objectKey: built ? objectKey : null,
          expiresAt: built ? DateTime.add(now, { seconds: KEEP_SECONDS }) : null,
          createdAt: now
        }).returning().pipe(Effect.orDie)

        const made = { kind: request.kind, format: request.format, outcome: row!.status as "ready" | "failed" }
        yield* count(ExportsCreated, made)
        yield* analytics.capture(userId, { _tag: "export_created", ...made }, { id: row!.id, at: now })
        return yield* toExport(row!)
      })

      const list = Effect.fn("Exports.list")(function*(userId: UserId) {
        const rows = yield* db.select().from(exports).where(eq(exports.userId, userId as `user_${string}`))
          .orderBy(desc(exports.createdAt)).limit(50).pipe(Effect.orDie)
        return yield* Effect.forEach(rows, toExport)
      })

      const find = Effect.fn("Exports.find")(function*(userId: UserId, id: ExportId) {
        const [row] = yield* db.select().from(exports).where(and(
          eq(exports.userId, userId as `user_${string}`),
          eq(exports.id, id as `export_${string}`)
        )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "export", id })
        return yield* toExport(row)
      })

      return Exports.of({ create, list, find })
    })
  )
}
