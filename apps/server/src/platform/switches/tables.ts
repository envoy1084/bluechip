import type { StockSymbol } from "@bluechip/domain/market/Market"
import { boolean, jsonb, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../db/columns.ts"

/** The global switches that are off, or were: a switch with no row is on. */
export const switches = pgTable("switches", {
  name: text("name", { enum: ["trading", "sponsorship", "automations", "assistant", "telegram"] }).primaryKey(),
  on: boolean("on").notNull(),
  /** For `trading`: the stocks it stops, every stock when empty. */
  stocks: jsonb("stocks").$type<ReadonlyArray<StockSymbol>>().notNull(),
  reason: text("reason"),
  changedBy: typeId("admin")("changed_by"),
  changedAt: dateTimeUtc("changed_at").notNull()
})
