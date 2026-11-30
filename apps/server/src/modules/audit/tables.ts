import { Client } from "@bluechip/domain/audit/Audit"
import { integer, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"

/**
 * Who did what for each user, hash-chained per user, for queries. Partitioned by month and append-only, which
 * drizzle-kit can't write: a custom migration creates it, `EventPartitions` its months, and drizzle-kit leaves it
 * alone (`tablesFilter`, and it isn't in `schema.ts`).
 */
export const auditLog = pgTable("audit_log", {
  id: typeId("audit")("id").notNull(),
  userId: typeId("user")("user_id").notNull(),
  /** The entry's place in its user's chain, from 1. */
  seq: integer("seq").notNull(),
  at: dateTimeUtc("at").notNull(),
  actor: text("actor", { enum: ["user", "agent", "automation", "assistant", "system", "admin", "support"] }).notNull(),
  actorId: text("actor_id"),
  via: text("via", { enum: ["web", "telegram", "assistant", "api", "schedule", "admin"] }).notNull(),
  action: text("action").notNull(),
  target: jsonb("target").$type<{ readonly type: string; readonly id: string } | null>(),
  outcome: text("outcome", { enum: ["allowed", "refused", "failed"] }).notNull(),
  reason: text("reason"),
  requestId: text("request_id"),
  traceId: text("trace_id"),
  client: jsonbSchema(Schema.NullOr(Client))("client"),
  summary: text("summary").notNull(),
  changes: jsonb("changes").$type<unknown>(),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull()
}, (table) => [primaryKey({ columns: [table.id, table.at] })])

/**
 * Each user's last audit entry: writing one takes this row's lock, so a user's entries chain in order. Not tied to the
 * user's row: the audit log outlives an account it records.
 */
export const auditHeads = pgTable("audit_heads", {
  userId: typeId("user")("user_id").primaryKey(),
  seq: integer("seq").notNull(),
  hash: text("hash").notNull()
})
