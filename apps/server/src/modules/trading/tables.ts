import { index, integer, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId, units } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"
import { agents } from "../agents/tables.ts"
import { intents } from "../intents/tables.ts"

/**
 * Trades sent from the account, by you or by an agent's key: quoted amounts until filled, then exactly what moved
 * (from the transaction's logs), with the Chainlink price it was checked against, and the intent it carried out.
 */
export const trades = pgTable("trades", {
  id: typeId("trade")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  intentId: typeId("intent")("intent_id").references(() => intents.id, { onDelete: "set null" }),
  agentId: typeId("agent")("agent_id").references(() => agents.id, { onDelete: "set null" }),
  source: text("source", { enum: ["owner", "agent", "approval"] }).notNull().default("owner"),
  symbol: text("symbol").notNull(),
  side: text("side", { enum: ["buy", "sell"] }).notNull(),
  /**
   * The stock a switch moves into: the trade is sent as a sale of `symbol` that pays in this stock, never in cash.
   * Once filled it is the switch's sale, beside a buy of this stock written with it (`TradeLedger.settle`).
   */
  switchTo: text("switch_to"),
  status: text("status", { enum: ["sending", "confirming", "filled", "failed"] }).notNull(),
  usdc: units("usdc").notNull(),
  shares: units("shares").notNull(),
  price: units("price").notNull(),
  reference: units("reference").notNull(),
  referenceStatus: text("reference_status", { enum: ["live", "paused", "stale"] }).notNull(),
  gapBps: integer("gap_bps").notNull(),
  userOpHash: text("user_op_hash"),
  txHash: text("tx_hash"),
  /** The pool's fee, in USDC base units, once filled. */
  fee: units("fee"),
  /**
   * bluechip's fee on the trade, in USDC base units, and its rate: this trade's share of its operation's one transfer
   * to bluechip (`legFees`), 0 for a trade on the side of an operation that didn't pay it.
   */
  bluechipFee: units("bluechip_fee").notNull().default(BigInt(0)),
  feeBps: integer("fee_bps").notNull().default(0),
  /** How much worse than Chainlink beyond the fee, in USDC base units (signed), once filled. */
  slippage: units("slippage"),
  /**
   * The trade's share of its operation's gas, in wei, once settled (`null` for trades before gas was recorded): what
   * it was charged, whoever paid.
   */
  gasWei: units("gas_wei"),
  /** Who paid it: the person (`account`: their ETH, or their cash through Circle) or bluechip (`sponsor`). */
  gasPaidBy: text("gas_paid_by", { enum: ["account", "sponsor"] }),
  createdAt: dateTimeUtc("created_at").notNull(),
  settledAt: dateTimeUtc("settled_at")
}, (table) => [index("trades_user_created_at_idx").on(table.userId, table.createdAt)])
