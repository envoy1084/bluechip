import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { boolean, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

const AGENT_STATUSES = ["draft", "locking", "active", "updating", "removing", "expired", "removed"] as const
const SESSION_STATUSES = ["draft", "locking", "active", "replaced", "revoked", "expired", "failed"] as const

/**
 * The user's agents: the template they started from, where their session stands, and which of their sessions is in
 * force (`current_session_id`) and which is on its way (`pending_session_id`: a lock, change or renewal).
 */
export const agents = pgTable("agents", {
  id: typeId("agent")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  templateId: text("template_id"),
  status: text("status", { enum: AGENT_STATUSES }).notNull(),
  paused: boolean("paused").notNull().default(false),
  /** Its nonce lane, given at creation, unique in the account and never given again: a lane is a nonce sequence. */
  lane: integer("lane").notNull(),
  currentSessionId: typeId("agentsession")("current_session_id"),
  pendingSessionId: typeId("agentsession")("pending_session_id"),
  createdAt: dateTimeUtc("created_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
}, (table) => [
  index("agents_user_created_at_idx").on(table.userId, table.createdAt),
  uniqueIndex("agents_user_lane_idx").on(table.userId, table.lane)
])

/**
 * Each set of policies locked (or being locked) for an agent, kept as its history: the spec (encoded `AgentSpec`), the
 * session key and Namera permission id, the grant once locked (`Grant.serialize`, server-only), its end, and the owner
 * operation in flight. A change shares its key and permission id with the session it replaces; a renewal has its own.
 */
export const agentSessions = pgTable("agent_sessions", {
  id: typeId("agentsession")("id").primaryKey(),
  agentId: typeId("agent")("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  spec: jsonbSchema(AgentSpec)("spec").notNull(),
  /** The catalog it was locked with: a renewal keeps it, a change can move it to a newer one. */
  catalog: text("catalog").notNull(),
  /** Where `AgentConfigs` stores the configuration its owner signed, to check against what the chain has. */
  configPointer: text("config_pointer").notNull(),
  /**
   * The contracts it was locked with (`SessionContracts`): their version's label, the guard in both slots, the rule set
   * and the hook. Reads about the session follow these, not the deployment's current ones; a change or renewal moves
   * the agent to the current ones.
   */
  contractsVersion: text("contracts_version").notNull(),
  tradeGuard: text("trade_guard").notNull(),
  standardRules: text("standard_rules").notNull(),
  sessionHook: text("session_hook").notNull(),
  /**
   * The release the agent moved from (`SessionContracts.movedFrom`), whose ledgers its configuration carries; set by the
   * session that moved it and kept by every later one on the same release, null if it never moved.
   */
  movedFromVersion: text("moved_from_version"),
  movedFromGuard: text("moved_from_guard"),
  movedFromRules: text("moved_from_rules"),
  movedFromHook: text("moved_from_hook"),
  sessionKey: text("session_key").notNull(),
  permissionId: text("permission_id"),
  grant: text("grant"),
  validUntil: dateTimeUtc("valid_until"),
  status: text("status", { enum: SESSION_STATUSES }).notNull(),
  userOpHash: text("user_op_hash"),
  createdBy: text("created_by", { enum: ["owner", "assistant", "automation"] }).notNull(),
  createdAt: dateTimeUtc("created_at").notNull(),
  installedAt: dateTimeUtc("installed_at"),
  endedAt: dateTimeUtc("ended_at")
}, (table) => [index("agent_sessions_agent_created_at_idx").on(table.agentId, table.createdAt)])

/**
 * Agents' session keys by address, encrypted (AES-256-GCM under `AGENT_KEY_ENCRYPTION_KEY`, the agent's id as
 * associated data); only signing reads them.
 */
export const sessionKeys = pgTable("session_keys", {
  address: text("address").primaryKey(),
  agentId: typeId("agent")("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  ciphertext: text("ciphertext").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
})

/**
 * Sessions on an account that bluechip didn't make, as the daily check found them: one row per account and permission
 * id, told once (`ForeignSessionFound`), `gone_at` once the account no longer holds it.
 */
export const foreignSessions = pgTable("foreign_sessions", {
  id: typeId("foreignsession")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  permissionId: text("permission_id").notNull(),
  foundAt: dateTimeUtc("found_at").notNull(),
  goneAt: dateTimeUtc("gone_at")
}, (table) => [uniqueIndex("foreign_sessions_user_permission_idx").on(table.userId, table.permissionId)])
