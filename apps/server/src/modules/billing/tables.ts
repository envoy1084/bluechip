import { index, pgTable, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId, units } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/**
 * Payments for a plan, from sent to paid or failed: what it bought (`plan`, `period`, `from`, `until`), its price, the
 * credit from the plan it replaced and the amount sent to the treasury. A paid one is what the plan's assignment
 * (`user_plans`, source `billing`) was made from. `credits` names the payment an upgrade took its credit from, and
 * `credited` is how much of a payment's value upgrades have taken, so no credit is given twice.
 */
export const billingPayments = pgTable("billing_payments", {
  id: typeId("payment")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan", { enum: ["plus", "pro"] }).notNull(),
  period: text("period", { enum: ["month", "year"] }).notNull(),
  price: units("price").notNull(),
  credit: units("credit").notNull(),
  credits: typeId("payment")("credits"),
  credited: units("credited").notNull().default(BigInt(0)),
  amount: units("amount").notNull(),
  from: dateTimeUtc("from").notNull(),
  until: dateTimeUtc("until").notNull(),
  status: text("status", { enum: ["pending", "paid", "failed"] }).notNull(),
  userOpHash: text("user_op_hash").notNull(),
  txHash: text("tx_hash"),
  createdAt: dateTimeUtc("created_at").notNull(),
  paidAt: dateTimeUtc("paid_at")
}, (table) => [index("billing_payments_user_until_idx").on(table.userId, table.until)])
