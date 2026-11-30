import { ExportFormat, ExportKind, ExportStatus } from "@bluechip/domain/exports/Export"
import { index, integer, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/** Exports of a user's history: what was asked, where it stands, and the object it was written to. */
export const exports = pgTable("exports", {
  id: typeId("export")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  requestId: text("request_id").notNull(),
  kind: text("kind", { enum: ExportKind.literals }).notNull(),
  format: text("format", { enum: ExportFormat.literals }).notNull(),
  taxYear: integer("tax_year"),
  status: text("status", { enum: ExportStatus.literals }).notNull(),
  objectKey: text("object_key"),
  expiresAt: dateTimeUtc("expires_at"),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [index("exports_user_idx").on(table.userId, table.createdAt)])
