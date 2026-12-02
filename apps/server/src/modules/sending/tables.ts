import { OperationKind, Payer } from "@bluechip/domain/gas/Gas"
import { doublePrecision, index, integer, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId, units } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/** Where an operation stands: waiting for a slot, with the bundler, in a block, dropped, or refused at the door. */
export const OPERATION_STATUSES = ["queued", "sent", "included", "dropped", "failed"] as const

/**
 * Every user operation bluechip sends, written before it goes out, so a restart follows it instead of sending it
 * again: whose, on which lane (`null`: the owner's key), what it is and who pays, the most it could cost, what it was
 * charged and billed, and where it ended up.
 */
export const userOperations = pgTable("user_operations", {
  hash: text("hash").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  account: text("account").notNull(),
  lane: integer("lane"),
  nonce: units("nonce").notNull(),
  kind: text("kind", { enum: OperationKind.literals }).notNull(),
  payer: text("payer", { enum: Payer.literals }).notNull(),
  maxUsd: doublePrecision("max_usd").notNull(),
  costUsd: doublePrecision("cost_usd"),
  /** What Alchemy billed for it, once its Gas Manager reports the sponsorship mined (`GasBilling`). */
  billedUsd: doublePrecision("billed_usd"),
  billedAt: dateTimeUtc("billed_at"),
  status: text("status", { enum: OPERATION_STATUSES }).notNull(),
  reason: text("reason"),
  txHash: text("tx_hash"),
  blockNumber: units("block_number"),
  createdAt: dateTimeUtc("created_at").notNull(),
  sentAt: dateTimeUtc("sent_at"),
  endedAt: dateTimeUtc("ended_at")
}, (table) => [index("user_operations_account_status_idx").on(table.account, table.status)])
