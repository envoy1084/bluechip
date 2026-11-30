import { GasMode, Payer } from "@bluechip/domain/gas/Gas"
import { doublePrecision, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/** Each user's gas setting for trades; none means the default (`sponsoredFirst`). */
export const gasSettings = pgTable("gas_settings", {
  userId: typeId("user")("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  mode: text("mode", { enum: GasMode.literals }).notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
})

/** What each user's gas cost in a month (UTC, `2026-11`), sponsored and paid in USDC, in dollars. */
export const gasMonths = pgTable("gas_months", {
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  month: text("month").notNull(),
  sponsoredUsd: doublePrecision("sponsored_usd").notNull().default(0),
  usdcUsd: doublePrecision("usdc_usd").notNull().default(0)
}, (table) => [primaryKey({ columns: [table.userId, table.month] })])

/** What bluechip sponsored in a day (UTC, `2026-11-30`), everyone's together, in dollars: the global cap's count. */
export const gasDays = pgTable("gas_days", {
  day: text("day").primaryKey(),
  sponsoredUsd: doublePrecision("sponsored_usd").notNull().default(0)
})

/**
 * The most each operation in flight can cost, held against its payer's budget until its receipt (`key`: the
 * operation's id).
 */
export const gasReservations = pgTable("gas_reservations", {
  key: text("key").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  payer: text("payer", { enum: Payer.literals }).notNull(),
  usd: doublePrecision("usd").notNull(),
  until: dateTimeUtc("until").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [index("gas_reservations_user_idx").on(table.userId, table.payer)])
