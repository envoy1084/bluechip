import { DomainEvent } from "@bluechip/domain/events/Catalog"
import { bigint, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"

/**
 * The chain's facts about bluechip's accounts, for queries: each log or operation once, with where it landed. It is
 * partitioned by month like the event log, so a custom migration creates it (`EventPartitions` its months) and
 * drizzle-kit leaves it alone. Unlike the event log it is correctable: a reorganisation deletes the orphaned fact's
 * row, and the event log keeps the reversal (`ChainFactReverted`).
 */
export const chainEvents = pgTable("chain_events", {
  id: uuid("id").notNull(),
  userId: typeId("user")("user_id").notNull(),
  account: text("account").notNull(),
  kind: text("kind", { enum: ["transfer", "userOperation", "recovery"] }).notNull(),
  blockNumber: bigint("block_number", { mode: "bigint" }).notNull(),
  blockHash: text("block_hash").notNull(),
  txHash: text("tx_hash").notNull(),
  logIndex: integer("log_index").notNull(),
  /** The event-log event it became, as the event carries it. */
  payload: jsonbSchema(DomainEvent)("payload").notNull(),
  eventId: uuid("event_id").notNull(),
  /** The block's time. */
  at: dateTimeUtc("at").notNull()
}, (table) => [primaryKey({ columns: [table.id, table.at] })])

/**
 * Where each of the watch's subscriptions has seen every log up to: a reconnect backfills from here to the head.
 */
export const chainWatchCursors = pgTable("chain_watch_cursors", {
  stream: text("stream", { enum: ["usdcIn", "recovery"] }).primaryKey(),
  blockNumber: bigint("block_number", { mode: "bigint" }).notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
})
