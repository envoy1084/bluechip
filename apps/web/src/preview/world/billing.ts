// The preview world's billing: every payment for a plan, the purchases prepared for Face ID, and how the next one
// sent ends (god mode makes it hang or fail). The plan in force is read from the paid payments, as the server reads
// it, so the plan page, the usage, the limits and a trade's fee all follow it.
import { Billing, type Checkout, type PaidPlan, Payment } from "@bluechip/domain/billing/Billing"
import type { PaymentId, SigningRequestId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import { type BillingPeriod, PRICES } from "@bluechip/domain/plans/Prices"
import * as DateTime from "effect/DateTime"
import type { ScenarioId } from "./cast.ts"
import { previewId } from "./ids.ts"

const DAY_MS = 86_400_000

/** How the next payment sent ends: paid a few seconds later, left pending, or failed. */
export type PaymentOutcome = "paid" | "pending" | "failed"

export interface BillingSlice {
  /** Newest first. */
  payments: Array<Payment>
  /** Purchases prepared for Face ID, with the request id each was asked with. */
  checkouts: Array<{ readonly requestId: string; readonly checkout: Checkout }>
  outcome: PaymentOutcome
  /** The next number for a made-up payment or request id. */
  nextId: number
}

/** A paid term as `termOf` reads it. */
export interface PaidTerm {
  readonly plan: PaidPlan
  readonly price: Usdc
  readonly from: DateTime.Utc
  readonly until: DateTime.Utc
}

const RANK: Readonly<Record<PlanName, number>> = { free: 0, plus: 1, pro: 2 }

/** A payment, paid unless said otherwise, from `from` for `days`. */
export const paymentOf = (
  n: number,
  fields: {
    readonly plan: PaidPlan
    readonly period: BillingPeriod
    readonly from: number
    readonly until: number
    readonly credit?: Usdc
    readonly status?: Payment["status"]
  }
): Payment => {
  const price = PRICES[fields.plan][fields.period]
  const credit = fields.credit ?? (BigInt(0) as Usdc)
  const status = fields.status ?? "paid"
  return new Payment({
    id: previewId("payment", n) as PaymentId,
    plan: fields.plan,
    period: fields.period,
    price,
    credit,
    amount: (price - credit) as Usdc,
    from: DateTime.makeUnsafe(fields.from),
    until: DateTime.makeUnsafe(fields.until),
    status,
    createdAt: DateTime.makeUnsafe(Math.min(fields.from, Date.now())),
    paidAt: status === "paid" ? DateTime.makeUnsafe(Math.min(fields.from, Date.now())) : null
  })
}

// What each scenario has paid: someone new and a starter are on Free, a typical account pays for Plus by the month,
// and a heavy one moved from Plus to Pro for a year, its unused Plus credited.
const startingPayments = (scenario: ScenarioId, now: number): Array<Payment> => {
  switch (scenario) {
    case "newPerson":
    case "starter":
      return []
    case "typical":
      return [
        paymentOf(2, { plan: "plus", period: "month", from: now - 12 * DAY_MS, until: now + 18 * DAY_MS }),
        paymentOf(1, { plan: "plus", period: "month", from: now - 42 * DAY_MS, until: now - 12 * DAY_MS })
      ]
    case "heavy":
      return [
        paymentOf(2, {
          plan: "pro",
          period: "year",
          from: now - 40 * DAY_MS,
          until: now + 325 * DAY_MS,
          credit: BigInt(4_500_000) as Usdc
        }),
        paymentOf(1, { plan: "plus", period: "month", from: now - 55 * DAY_MS, until: now - 25 * DAY_MS })
      ]
  }
}

export const makeBilling = (scenario: ScenarioId, now: Date): BillingSlice => ({
  payments: startingPayments(scenario, now.getTime()),
  checkouts: [],
  outcome: "paid",
  nextId: 100
})

const at = (time: DateTime.Utc) => DateTime.toEpochMillis(time)

/** The paid payment covering `now`, the larger plan first: the plan in force. */
const coveringNow = (billing: BillingSlice, now: number): Payment | undefined =>
  billing.payments
    .filter((payment) => payment.status === "paid" && at(payment.from) <= now && at(payment.until) > now)
    .toSorted((a, b) => RANK[b.plan] - RANK[a.plan])[0]

/** The plan in force at `now`: the paid plan covering it, else Free. */
export const planInForce = (billing: BillingSlice, now: number): PlanName => coveringNow(billing, now)?.plan ?? "free"

/** The paid term in force at `now`, as `termOf` reads it; `null` on Free. */
export const paidTermOf = (billing: BillingSlice, now: number): PaidTerm | null => {
  const payment = coveringNow(billing, now)
  return payment === undefined ?
    null :
    { plan: payment.plan, price: payment.price, from: payment.from, until: payment.until }
}

const newestFirst = (payments: ReadonlyArray<Payment>) => payments.toSorted((a, b) => at(b.createdAt) - at(a.createdAt))

/**
 * The account's billing at `now`: the plan in force until the end of its paid run (the same plan paid again runs on),
 * the smaller plan paid to start after it, and every payment, newest first.
 */
export const billingOf = (billing: BillingSlice, now: number, traded = Usdc.make(BigInt(0))): Billing => {
  const current = coveringNow(billing, now)
  const paid = billing.payments.filter((payment) => payment.status === "paid")
  if (current === undefined) {
    return new Billing({ plan: "free", until: null, next: null, payments: newestFirst(billing.payments), traded })
  }

  let until = current.until
  let next = paid.find((payment) => payment.plan === current.plan && at(payment.from) === at(until))
  while (next !== undefined) {
    until = next.until
    next = paid.find((payment) => payment.plan === current.plan && at(payment.from) === at(until))
  }
  const queued = paid.find((payment) => RANK[payment.plan] < RANK[current.plan] && at(payment.from) >= at(until))

  return new Billing({
    plan: current.plan,
    until,
    next: queued === undefined ? null : { plan: queued.plan, from: queued.from, until: queued.until },
    payments: newestFirst(billing.payments),
    traded
  })
}

/** A made-up signing request id for a purchase. */
export const checkoutId = (n: number) => previewId("signing", 50_000 + n) as SigningRequestId

/** Puts the account on `plan` now, for `daysLeft` more days of a month (Free ends any paid plan), as if paid. */
export const putOnPlan = (billing: BillingSlice, plan: PlanName, daysLeft: number, now: number) => {
  const past = billing.payments.filter((payment) => at(payment.until) <= now || payment.status !== "paid")
  if (plan === "free") {
    billing.payments = past
    return
  }
  const until = now + daysLeft * DAY_MS
  const payment = paymentOf(billing.nextId++, { plan, period: "month", from: until - 30 * DAY_MS, until })
  billing.payments = [payment, ...past]
}

/** Queues Plus to start when Pro ends, as a downgrade paid ahead; nothing when the account isn't on Pro. */
export const queueDowngrade = (billing: BillingSlice, now: number) => {
  const view = billingOf(billing, now)
  if (view.plan !== "pro" || view.until === null || view.next !== null) return
  const from = at(view.until)
  billing.payments = [
    paymentOf(billing.nextId++, { plan: "plus", period: "month", from, until: from + 30 * DAY_MS }),
    ...billing.payments
  ]
}
