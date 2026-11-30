import { index, integer, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"

/** bluechip's admins and support staff, added only from the command line (`bin/admin.ts`), never through the API. */
export const admins = pgTable("admins", {
  id: typeId("admin")("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "support"] }).notNull(),
  createdAt: dateTimeUtc("created_at").notNull(),
  removedAt: dateTimeUtc("removed_at")
})

/** Admins' own passkeys, enrolled from an invite: never a user's, so a user's passkey can't sign in as an admin. */
export const adminPasskeys = pgTable("admin_passkeys", {
  id: typeId("adminpasskey")("id").primaryKey(),
  adminId: typeId("admin")("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  credentialId: text("credential_id").notNull().unique(),
  coseKey: text("cose_key").notNull(),
  publicKey: text("public_key").notNull(),
  counter: integer("counter").notNull(),
  transports: text("transports").array().notNull(),
  createdAt: dateTimeUtc("created_at").notNull(),
  lastUsedAt: dateTimeUtc("last_used_at")
}, (table) => [index("admin_passkeys_admin_idx").on(table.adminId)])

/** One-time enrollment codes, made from the command line: a code's SHA-256 (the link holds the code), for 24 hours. */
export const adminInvites = pgTable("admin_invites", {
  codeHash: text("code_hash").primaryKey(),
  adminId: typeId("admin")("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  usedAt: dateTimeUtc("used_at")
})

/** Admins' sessions: a token's SHA-256 (the cookie holds the token), short-lived. */
export const adminSessions = pgTable("admin_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminId: typeId("admin")("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [index("admin_sessions_admin_idx").on(table.adminId)])
