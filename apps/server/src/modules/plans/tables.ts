import { EntitlementKey, EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import { Meter } from "@bluechip/domain/plans/Meters"
import { AssignmentSource, PlanName } from "@bluechip/domain/plans/Plan"
import { doublePrecision, index, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/**
 * Which plan version each user is on, from when until when, and why. A user with none is on `free`'s first version
 * (the plans themselves are versioned data in the domain, `FREE_PLAN`: a version never changes once used).
 */
export const userPlans = pgTable("user_plans", {
  id: uuid("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan", { enum: PlanName.literals }).notNull(),
  version: integer("version").notNull(),
  source: text("source", { enum: AssignmentSource.literals }).notNull(),
  reason: text("reason"),
  from: dateTimeUtc("from").notNull(),
  until: dateTimeUtc("until")
}, (table) => [index("user_plans_user_idx").on(table.userId, table.from)])

/** One entitlement changed for one user, with a reason, who set it and until when; removed ones are kept. */
export const entitlementOverrides = pgTable("entitlement_overrides", {
  id: typeId("override")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  key: text("key", { enum: EntitlementKey.literals }).notNull(),
  value: jsonbSchema(EntitlementValue)("value").notNull(),
  reason: text("reason").notNull(),
  setBy: typeId("admin")("set_by").notNull(),
  until: dateTimeUtc("until"),
  createdAt: dateTimeUtc("created_at").notNull(),
  removedAt: dateTimeUtc("removed_at")
}, (table) => [index("entitlement_overrides_user_idx").on(table.userId)])

/**
 * Each meter's total for a user and a period (`2026-11-30` a day, `2026-11` a month), kept in the transaction of each
 * of its usage events (`usage_events`, partitioned by month, written by a custom migration).
 */
export const usageCounters = pgTable("usage_counters", {
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  meter: text("meter", { enum: Meter.literals }).notNull(),
  period: text("period").notNull(),
  total: doublePrecision("total").notNull()
}, (table) => [primaryKey({ columns: [table.userId, table.meter, table.period] })])

/** Usage events, for queries: one metered fact each, id a UUIDv5 of its meter and fact. */
export const usageEvents = pgTable("usage_events", {
  id: uuid("id").notNull(),
  userId: typeId("user")("user_id").notNull(),
  meter: text("meter", { enum: Meter.literals }).notNull(),
  quantity: doublePrecision("quantity").notNull(),
  fact: text("fact").notNull(),
  period: text("period").notNull(),
  plan: text("plan").notNull(),
  version: integer("version").notNull(),
  /** The start of the month it counts in: with the id, its key. */
  at: dateTimeUtc("at").notNull(),
  recordedAt: dateTimeUtc("recorded_at").notNull()
}, (table) => [primaryKey({ columns: [table.id, table.at] })])
