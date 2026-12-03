/**
 * Plans, limits and gas: a user's plan and overrides changing, a limit reached, bluechip's switches, and what each
 * operation's gas cost and who paid it.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { PaidPlan } from "../billing/Billing.ts"
import { Payer } from "../gas/Gas.ts"
import { AdminId, PaymentId } from "../Ids.ts"
import { Usdc } from "../market/Units.ts"
import { EntitlementKey, EntitlementValue } from "../plans/Entitlements.ts"
import { PlanName } from "../plans/Plan.ts"
import { BillingPeriod } from "../plans/Prices.ts"
import { SwitchName } from "../plans/Switches.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const PlanEvents = {
  PlanAssigned: { plan: PlanName, version: Schema.Int, by: Schema.NullOr(AdminId), reason: Schema.String },
  PlanPaid: {
    paymentId: PaymentId,
    plan: PaidPlan,
    period: BillingPeriod,
    amount: Usdc,
    from: Schema.DateTimeUtc,
    until: Schema.DateTimeUtc
  },
  OverrideSet: {
    key: EntitlementKey,
    value: EntitlementValue,
    until: Schema.NullOr(Schema.DateTimeUtc),
    by: AdminId,
    reason: Schema.String
  },
  OverrideRemoved: { key: EntitlementKey, by: AdminId, reason: Schema.String },
  LimitReached: { key: EntitlementKey, limit: Schema.Number },
  SwitchChanged: { name: SwitchName, on: Schema.Boolean, by: AdminId, reason: Schema.String },
  GasPaid: { userOpHash: Schema.String, payer: Payer, usd: Schema.Number, gasUsed: Schema.BigInt }
}
