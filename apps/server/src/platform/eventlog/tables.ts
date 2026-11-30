import { DomainEvent } from "@bluechip/domain/events/Catalog"
import { sql } from "drizzle-orm"
import { bigint, pgTable, primaryKey, smallint, text, uuid } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../db/columns.ts"

/**
 * The event log, for queries. It is partitioned by month, which drizzle-kit can't write: a custom migration creates it
 * (with its default partition and the trigger that refuses updates and deletes), `EventPartitions` its months, and
 * drizzle-kit leaves it alone (`tablesFilter`, and it isn't in `schema.ts`).
 */
export const events = pgTable("events", {
  id: uuid("id").notNull(),
  /**
   * The writing transaction (`pg_current_xact_id()`, as a number: Effect's client reads `xid8` only as binary):
   * consumers read in commit order, only transactions every reader can see.
   */
  tx: bigint("tx", { mode: "bigint" }).notNull().default(sql`pg_current_xact_id()::text::bigint`),
  type: text("type").notNull(),
  userId: typeId("user")("user_id"),
  account: text("account"),
  /** One of `BUCKETS` partitions of users, each read in order by one consumer at a time. */
  bucket: smallint("bucket").notNull(),
  payload: jsonbSchema(DomainEvent)("payload").notNull(),
  causationId: uuid("causation_id"),
  correlationId: text("correlation_id"),
  traceId: text("trace_id"),
  at: dateTimeUtc("at").notNull()
}, (table) => [primaryKey({ columns: [table.id, table.at] })])

/** Each consumer group's place in each bucket of the event log: the last event it handled, in commit order. */
export const eventCursors = pgTable("event_cursors", {
  group: text("group").notNull(),
  bucket: smallint("bucket").notNull(),
  lastTx: bigint("last_tx", { mode: "bigint" }).notNull(),
  lastId: uuid("last_id").notNull()
}, (table) => [primaryKey({ columns: [table.group, table.bucket] })])
