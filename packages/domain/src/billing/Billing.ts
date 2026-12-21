/**
 * Paying for a plan: prepaid in USDC from the account, a month or a year, sent to bluechip's treasury Safe with one
 * Face ID. What a purchase costs and when it runs is pure (`termOf`): a new plan starts now, the same plan again
 * starts when the current one ends, a larger plan starts now with the unused part of the smaller one credited, and a
 * smaller one starts when the larger one ends.
 *
 * @since 0.0.0
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { PaymentId, SigningRequestId } from "../Ids.ts"
import { Usdc } from "../market/Units.ts"
import { PlanName } from "../plans/Plan.ts"
import { BillingPeriod, PRICES } from "../plans/Prices.ts"
import { CeremonyOptions } from "../WebAuthn.ts"

/**
 * A plan that is paid for.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const PaidPlan = Schema.Literals(["plus", "pro"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type PaidPlan = typeof PaidPlan.Type

/**
 * Where a payment stands: sent and waiting for its receipt, paid (the plan runs), or failed (nothing changed).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const PaymentStatus = Schema.Literals(["pending", "paid", "failed"])

/**
 * One payment for a plan: what it bought, for how long, what it cost after any credit, and where it stands.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Payment extends Schema.Class<Payment>("@bluechip/domain/billing/Billing/Payment")({
  id: PaymentId,
  plan: PaidPlan,
  period: BillingPeriod,
  price: Usdc,
  credit: Usdc,
  amount: Usdc,
  from: Schema.DateTimeUtc,
  until: Schema.DateTimeUtc,
  status: PaymentStatus,
  createdAt: Schema.DateTimeUtc,
  paidAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}

/**
 * A plan's purchase prepared for the user's passkey: what it buys and costs, from when until when, and the signing
 * ceremony.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Checkout extends Schema.Class<Checkout>("@bluechip/domain/billing/Billing/Checkout")({
  id: SigningRequestId,
  options: CeremonyOptions,
  plan: PaidPlan,
  period: BillingPeriod,
  price: Usdc,
  credit: Usdc,
  amount: Usdc,
  from: Schema.DateTimeUtc,
  until: Schema.DateTimeUtc,
  /** Whether this also deploys the account (its first transaction). */
  deploysAccount: Schema.Boolean,
  expiresAt: Schema.DateTimeUtc
}) {}

/**
 * A user's billing: the plan in force and until when, a smaller plan paid to start when it ends, every payment,
 * newest first, and what they traded in the last 30 days (filled trades' cash, a switch once), for what another plan
 * would have saved.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Billing extends Schema.Class<Billing>("@bluechip/domain/billing/Billing/Billing")({
  plan: PlanName,
  until: Schema.NullOr(Schema.DateTimeUtc),
  next: Schema.NullOr(Schema.Struct({ plan: PaidPlan, from: Schema.DateTimeUtc, until: Schema.DateTimeUtc })),
  payments: Schema.Array(Payment),
  traded: Usdc
}) {}

const RANK: Readonly<Record<PlanName, number>> = { free: 0, plus: 1, pro: 2 }

/**
 * When a period bought at `from` ends: a calendar month or year later.
 *
 * @stability unstable
 * @category billing
 * @since 0.0.0
 */
export const periodEnd = (from: DateTime.Utc, period: BillingPeriod): DateTime.Utc =>
  DateTime.add(from, period === "month" ? { months: 1 } : { years: 1 })

/**
 * What buying `plan` for `period` at `now` costs and when it runs, given the paid plan in force (`paid`, `null` on
 * free or once it has ended):
 * - nothing paid: from now;
 * - the same plan: from when the paid one ends, adding to it;
 * - a larger plan: from now, the unused share of what was paid for the smaller one credited (never past the price),
 *   less what earlier upgrades already took of it (`credited`);
 * - a smaller plan: from when the larger one ends.
 *
 * **Example** (Pro for a month, halfway through a month of Plus)
 *
 * ```ts import.meta.vitest
 * import { termOf } from "@bluechip/domain/billing/Billing"
 * import * as DateTime from "effect/DateTime"
 *
 * const paid = {
 *   plan: "plus",
 *   price: 9_000_000n,
 *   from: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
 *   until: DateTime.makeUnsafe("2026-12-31T00:00:00Z")
 * } as const
 * termOf({ plan: "pro", period: "month", now: DateTime.makeUnsafe("2026-12-16T00:00:00Z"), paid: paid as never }).credit
 * // => 4_500_000n
 * ```
 *
 * @stability unstable
 * @category billing
 * @since 0.0.0
 */
export const termOf = (options: {
  readonly plan: PaidPlan
  readonly period: BillingPeriod
  readonly now: DateTime.Utc
  readonly paid: {
    readonly plan: PaidPlan
    readonly price: Usdc
    readonly from: DateTime.Utc
    readonly until: DateTime.Utc
    readonly credited?: Usdc
  } | null
}): {
  readonly price: Usdc
  readonly credit: Usdc
  readonly amount: Usdc
  readonly from: DateTime.Utc
  readonly until: DateTime.Utc
} => {
  const price = PRICES[options.plan][options.period]
  const { now, paid } = options
  const inForce = paid !== null && DateTime.isGreaterThan(paid.until, now)
  const startsLater = inForce && RANK[options.plan] <= RANK[paid.plan]
  const from = startsLater ? paid.until : now

  let credit = BigInt(0)
  if (inForce && RANK[options.plan] > RANK[paid.plan]) {
    const length = BigInt(DateTime.toEpochMillis(paid.until) - DateTime.toEpochMillis(paid.from))
    // A term that hasn't started is unused from its start, and what earlier upgrades took of it is used.
    const start = DateTime.max(paid.from, now)
    const left = BigInt(DateTime.toEpochMillis(paid.until) - DateTime.toEpochMillis(start))
    const unused = length <= BigInt(0) ? BigInt(0) : paid.price * left / length - (paid.credited ?? BigInt(0))
    credit = unused <= BigInt(0) ? BigInt(0) : unused < price ? unused : price
  }

  return {
    price,
    credit: Usdc.make(credit),
    amount: Usdc.make(price - credit),
    from,
    until: periodEnd(from, options.period)
  }
}
