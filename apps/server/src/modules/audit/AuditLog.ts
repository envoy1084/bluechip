// The audit log: every action taken for a user, by anyone or anything, in the transaction of the action (`record`).
// Each user's entries form a hash chain (`hash = sha256(prev_hash ‖ canonical(entry))`, `packages/domain/src/audit/`):
// writing takes the user's head (`audit_heads`) with its row locked, so entries chain in order, and any later edit,
// deletion or insertion breaks the chain, which `AuditVerifier` walks daily. The client is a salted hash of its
// address (the salt rotates monthly: `AUDIT_IP_SALT`) and its browser's family, never the address itself.
import {
  type Actor,
  AuditEntry,
  chainHash,
  GENESIS_HASH,
  type Outcome,
  SECURITY_ACTIONS,
  type Via
} from "@bluechip/domain/audit/Audit"
import type { AuditEventId, UserId } from "@bluechip/domain/Ids"
import { and, desc, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { createHash } from "node:crypto"
import { typeid } from "typeid-js"
import type { Executor } from "../../platform/db/Database.ts"
import { Database } from "../../platform/db/Database.ts"
import { currentTraceId, EventContext } from "../../platform/eventlog/EventContext.ts"
import { auditHeads, auditLog } from "./tables.ts"

/** An action to record: whose account, who acted and through what, what on, how it ended, and what changed. */
export interface AuditInput {
  readonly userId: UserId
  readonly actor: Actor
  readonly actorId?: string | null | undefined
  readonly via: Via
  readonly action: string
  readonly target?: { readonly type: string; readonly id: string } | null | undefined
  readonly outcome: Outcome
  readonly reason?: string | null | undefined
  readonly summary: string
  readonly changes?: unknown
}

/** Which of a user's entries to read. */
export interface AuditQuery {
  readonly actor?: Actor | undefined
  readonly actorId?: string | undefined
  /** An action's subject (`agent`, `trade`): the part before its dot. */
  readonly subject?: string | undefined
  /** From this moment, inclusive. */
  readonly from?: DateTime.Utc | undefined
  /** Until this moment, exclusive: a day's range ends at the next day's midnight. */
  readonly to?: DateTime.Utc | undefined
  readonly actions?: ReadonlyArray<string> | undefined
}

/** The most entries one export holds. */
export const EXPORT_LIMIT = 10_000

/** A browser's family from its user agent, as the audit log keeps it: never the full string. */
export const userAgentFamily = (userAgent: string): string => {
  if (/Telegram/i.test(userAgent)) return "Telegram"
  if (/Edg\//.test(userAgent)) return "Edge"
  if (/Firefox\//.test(userAgent)) return "Firefox"
  if (/Chrome\//.test(userAgent)) return "Chrome"
  if (/Safari\//.test(userAgent)) return "Safari"
  return userAgent === "" ? "unknown" : "other"
}

type Row = typeof auditLog.$inferSelect

const toEntry = (row: Row) =>
  new AuditEntry({
    id: row.id as AuditEventId,
    at: row.at,
    userId: row.userId as UserId,
    actor: row.actor,
    actorId: row.actorId,
    via: row.via,
    action: row.action,
    target: row.target ?? null,
    outcome: row.outcome,
    reason: row.reason,
    requestId: row.requestId,
    traceId: row.traceId,
    client: row.client,
    summary: row.summary,
    changes: (row.changes ?? null) as never,
    prevHash: row.prevHash,
    hash: row.hash
  })

/** The audit log. */
export class AuditLog extends Context.Service<AuditLog, {
  /** Records `input` in `tx`, chained after the user's last entry. */
  readonly record: (tx: Executor, input: AuditInput) => Effect.Effect<AuditEntry>
  /** A user's entries, newest first, a page at a time (`before`: the last page's last id). */
  readonly page: (
    userId: UserId,
    query: AuditQuery & {
      readonly size: number
      readonly before?: string | undefined
    }
  ) => Effect.Effect<{ readonly items: ReadonlyArray<AuditEntry>; readonly nextPageToken: string | null }>
  /** A user's entries, oldest first: the newest `EXPORT_LIMIT` of them. */
  readonly export: (userId: UserId, query: AuditQuery) => Effect.Effect<ReadonlyArray<AuditEntry>>
  /** A user's whole chain, in its order, for verifying it. */
  readonly chain: (userId: UserId) => Effect.Effect<ReadonlyArray<AuditEntry>>
}>()("@bluechip/server/AuditLog") {
  static readonly layer = Layer.effect(
    AuditLog,
    Effect.gen(function*() {
      const db = yield* Database
      const salt = yield* Config.Redacted("AUDIT_IP_SALT")

      const clientOf = Effect.gen(function*() {
        const work = yield* EventContext
        if (work.client === null) return null
        const month = DateTime.formatIso(yield* DateTime.now).slice(0, 7)
        return {
          ipHash: createHash("sha256").update(`${Redacted.value(salt)}:${month}:${work.client.address}`).digest("hex"),
          userAgent: userAgentFamily(work.client.userAgent)
        }
      })

      // In a transaction of its own, or a savepoint of the caller's: the head's lock is held until the entry commits.
      const record = Effect.fn("AuditLog.record")(function*(executor: Executor, input: AuditInput) {
        const work = yield* EventContext
        const owner = input.userId as `user_${string}`
        const unchained = {
          id: typeid("audit").toString() as AuditEventId,
          at: yield* DateTime.now,
          userId: input.userId,
          actor: input.actor,
          actorId: input.actorId ?? null,
          via: input.via,
          action: input.action,
          target: input.target ?? null,
          outcome: input.outcome,
          reason: input.reason ?? null,
          requestId: work.requestId,
          traceId: yield* currentTraceId,
          client: yield* clientOf,
          summary: input.summary,
          changes: (input.changes ?? null) as never
        }

        const entry = yield* executor.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.insert(auditHeads).values({ userId: owner, seq: 0, hash: GENESIS_HASH }).onConflictDoNothing()
            const [head] = yield* tx.select().from(auditHeads).where(eq(auditHeads.userId, owner)).for("update")
            const hash = yield* chainHash(head!.hash, unchained)

            yield* tx.insert(auditLog).values({
              ...unchained,
              id: unchained.id as `audit_${string}`,
              userId: owner,
              seq: head!.seq + 1,
              prevHash: head!.hash,
              hash
            })
            yield* tx.update(auditHeads).set({ seq: head!.seq + 1, hash }).where(eq(auditHeads.userId, owner))
            return new AuditEntry({ ...unchained, prevHash: head!.hash, hash })
          })
        ).pipe(Effect.orDie)
        yield* Effect.annotateCurrentSpan("audit.action", input.action)
        return entry
      })

      const where = (userId: UserId, query: AuditQuery): Array<SQL | undefined> => [
        eq(auditLog.userId, userId as `user_${string}`),
        query.actor === undefined ? undefined : eq(auditLog.actor, query.actor),
        query.actorId === undefined ? undefined : eq(auditLog.actorId, query.actorId),
        query.subject === undefined ? undefined : sql`split_part(${auditLog.action}, '.', 1) = ${query.subject}`,
        query.from === undefined ? undefined : gte(auditLog.at, query.from),
        query.to === undefined ? undefined : lt(auditLog.at, query.to),
        query.actions === undefined ? undefined : inArray(auditLog.action, [...query.actions])
      ]

      const page = Effect.fn("AuditLog.page")(function*(
        userId: UserId,
        query: AuditQuery & {
          readonly size: number
          readonly before?: string | undefined
        }
      ) {
        // Page tokens are the last entry's place in its user's chain, which never changes.
        const before = query.before === undefined ? undefined : Number(query.before)
        const rows = yield* db.select().from(auditLog)
          .where(and(...where(userId, query), before === undefined ? undefined : lt(auditLog.seq, before)))
          .orderBy(desc(auditLog.seq)).limit(query.size + 1).pipe(Effect.orDie)
        const items = rows.slice(0, query.size)
        return {
          items: items.map(toEntry),
          nextPageToken: rows.length > query.size ? String(items[items.length - 1]!.seq) : null
        }
      })

      const exportEntries = Effect.fn("AuditLog.export")(function*(userId: UserId, query: AuditQuery) {
        const rows = yield* db.select().from(auditLog).where(and(...where(userId, query)))
          .orderBy(desc(auditLog.seq)).limit(EXPORT_LIMIT).pipe(Effect.orDie)
        return rows.reverse().map(toEntry)
      })

      const chain = Effect.fn("AuditLog.chain")(function*(userId: UserId) {
        const rows = yield* db.select().from(auditLog).where(eq(auditLog.userId, userId as `user_${string}`))
          .orderBy(auditLog.seq).pipe(Effect.orDie)
        return rows.map(toEntry)
      })

      return AuditLog.of({ record, page, export: exportEntries, chain })
    })
  )
}

/** The account's security log: its sign-ins, owners, recoveries and agents' keys. */
export const securityQuery: AuditQuery = { actions: SECURITY_ACTIONS }
