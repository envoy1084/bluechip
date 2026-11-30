import { index, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"

/** bluechip's admins and support staff, added only from the command line (`bin/admin.ts`), never through the API. */
export const admins = pgTable("admins", {
  id: typeId("admin")("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "support"] }).notNull(),
  createdAt: dateTimeUtc("created_at").notNull(),
  removedAt: dateTimeUtc("removed_at")
})

/** Admins' sessions: a token's SHA-256 (the cookie holds the token), short-lived. */
export const adminSessions = pgTable("admin_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminId: typeId("admin")("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [index("admin_sessions_admin_idx").on(table.adminId)])
