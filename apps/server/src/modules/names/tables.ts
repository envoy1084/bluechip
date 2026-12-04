import { integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { agents } from "../agents/tables.ts"

/**
 * Every agent bluechip has listed on an ERC-8004 Identity Registry: names keep only their own listing, and a token is
 * never burnt, so this is where the domain's `/.well-known/agent-registration.json` finds them all.
 */
export const erc8004Listings = pgTable("erc8004_listings", {
  chainId: integer("chain_id").notNull(),
  registry: text("registry").notNull(),
  tokenId: text("token_id").notNull(),
  agentId: typeId("agent")("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  listedAt: dateTimeUtc("listed_at").notNull()
}, (table) => [primaryKey({ columns: [table.chainId, table.registry, table.tokenId] })])
