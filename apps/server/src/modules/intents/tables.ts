import { Decision, Leg } from "@bluechip/domain/intents/Intent"
import { Route, RoutePlan } from "@bluechip/domain/trading/Route"
import { sql } from "drizzle-orm"
import { boolean, check, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId, units } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"
import { agents } from "../agents/tables.ts"

const INTENT_STATUSES = [
  "proposed",
  "deciding",
  "waiting",
  "needsApproval",
  "awaitingSignature",
  "sending",
  "confirming",
  "filled",
  "failed",
  "blocked",
  "declined",
  "expired",
  "cancelled"
] as const

/**
 * Every trade anyone wants to make, yours included: who asked (`source`), who signs (`executor`), the trade (`leg`),
 * why, the plan it's part of, whether it asks you first, what the pipeline decided, and how it ended. `dedupe_key` makes a retried request or a repeated automation
 * fire create one intent.
 */
export const intents = pgTable("intents", {
  id: typeId("intent")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  agentId: typeId("agent")("agent_id").references(() => agents.id, { onDelete: "cascade" }),
  sessionId: typeId("agentsession")("session_id"),
  source: text("source", { enum: ["owner", "assistant", "automation", "channel", "mcp"] }).notNull(),
  sourceId: text("source_id"),
  executor: text("executor", { enum: ["agent", "owner"] }).notNull(),
  /** Waits for your approval whatever the agent's policies allow: an automation that asks you first. */
  ask: boolean("ask").notNull().default(false),
  dedupeKey: text("dedupe_key").notNull(),
  leg: jsonbSchema(Leg)("leg").notNull(),
  /** The plan of several trades it belongs to (an automation's run), and the operation of it that carries it. */
  batchId: text("batch_id"),
  wave: integer("wave"),
  reason: text("reason").notNull(),
  /** The nonce lane it is sent on: its agent's; `null` for your own trades, on the owner's key. */
  lane: integer("lane"),
  /** The route it was planned with; every candidate is in `intent_routes`. */
  route: jsonbSchema(Route)("route"),
  status: text("status", { enum: INTENT_STATUSES }).notNull(),
  decision: jsonbSchema(Decision)("decision"),
  signingRequestId: typeId("signing")("signing_request_id"),
  userOpHash: text("user_op_hash"),
  tradeId: typeId("trade")("trade_id"),
  retryAt: dateTimeUtc("retry_at"),
  expiresAt: dateTimeUtc("expires_at"),
  createdAt: dateTimeUtc("created_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
}, (table) => [
  uniqueIndex("intents_user_dedupe_key_idx").on(table.userId, table.dedupeKey),
  index("intents_user_created_at_idx").on(table.userId, table.createdAt),
  index("intents_agent_created_at_idx").on(table.agentId, table.createdAt),
  index("intents_status_idx").on(table.status),
  index("intents_batch_idx").on(table.batchId, table.wave)
])

/**
 * Cash and shares promised to operations in flight, one row per holder and asset (`Reservations`): an agent's
 * operation holds under its first intent, one you signed (your trades, a withdrawal) under its signing request. A
 * buy's USDC, a sale's shares, a withdrawal's USDC, until its receipt, its drop or `until`.
 */
export const reservations = pgTable("reservations", {
  intentId: typeId("intent")("intent_id").references(() => intents.id, { onDelete: "cascade" }),
  signingRequestId: typeId("signing")("signing_request_id"),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  asset: text("asset").notNull(),
  amount: units("amount").notNull(),
  until: dateTimeUtc("until").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  uniqueIndex("reservations_intent_asset_idx").on(table.intentId, table.asset),
  uniqueIndex("reservations_signing_request_asset_idx").on(table.signingRequestId, table.asset),
  index("reservations_user_asset_idx").on(table.userId, table.asset),
  check(
    "reservations_one_holder",
    sql`(${table.intentId} is null) <> (${table.signingRequestId} is null)`
  )
])

/**
 * Each intent's latest plan (`RoutePlanner`): every candidate compared, the chosen one and why, and its legs' built
 * calldata (an aggregator's; `null` for the exchange's pools), so the route is sent as planned.
 */
export const intentRoutes = pgTable("intent_routes", {
  intentId: typeId("intent")("intent_id").primaryKey().references(() => intents.id, { onDelete: "cascade" }),
  plan: jsonbSchema(RoutePlan)("plan").notNull(),
  built: jsonbSchema(Schema.Array(Schema.NullOr(Schema.String)))("built").notNull(),
  plannedAt: dateTimeUtc("planned_at").notNull()
})
