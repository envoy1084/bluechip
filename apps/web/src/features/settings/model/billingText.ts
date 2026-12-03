// Your billing in words for the plan page: the plan in force and what comes next, what each plan's button does for
// you, a purchase's figures before Face ID, your payments, and what a refused purchase means.
import type { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { Billing, Checkout, PaidPlan, Payment } from "@bluechip/domain/billing/Billing"
import { Conflict, InsufficientCash, Unavailable } from "@bluechip/domain/Errors"
import { Usdc } from "@bluechip/domain/market/Units"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { formatDate, formatMoney } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { usdcDollars } from "../../../lib/amounts.ts"
import { planTitle } from "../../../lib/planOffers.ts"
import { unavailableProblem } from "../../../lib/unavailableProblem.ts"

const RANK: Readonly<Record<PlanName, number>> = { free: 0, plus: 1, pro: 2 }

const day = (at: DateTime.Utc, timeZone: string) => formatDate(DateTime.toDateUtc(at), { timeZone, time: false })
const money = (usdc: bigint) => formatMoney(usdcDollars(usdc))

/**
 * The plan in force in a sentence or two: "You're on Free." or "Plus runs until Fri 3 Jan, then ends: it doesn't
 * renew by itself.", with what comes next when a smaller plan is paid to start after it.
 */
export const planInForceText = (billing: Pick<Billing, "plan" | "until" | "next">, timeZone: string): string => {
  if (billing.plan === "free" || billing.until === null) return "You're on Free."
  const runs = `${planTitle(billing.plan)} runs until ${day(billing.until, timeZone)}`
  if (billing.next !== null) {
    return `${runs}, then ${planTitle(billing.next.plan)} until ${day(billing.next.until, timeZone)}.`
  }
  return `${runs}, then you're back on Free unless you pay again. It doesn't renew by itself.`
}

/** What one plan's button does for you now. */
export type PlanChoice =
  | { readonly _tag: "Current" }
  | { readonly _tag: "Buy"; readonly plan: PaidPlan; readonly label: string }
  | { readonly _tag: "Note"; readonly text: string }

/**
 * What choosing `plan` would do on `billing`: Free is where you are or where a paid plan ends; the plan you're on is
 * renewed after it; a larger plan is an upgrade now; a smaller one starts when yours ends (once one is queued, that's
 * what it says).
 */
export const planChoice = (
  plan: PlanName,
  billing: Pick<Billing, "plan" | "until" | "next">,
  period: BillingPeriod,
  timeZone: string
): PlanChoice => {
  if (plan === "free") {
    return billing.plan === "free" ?
      { _tag: "Current" } :
      { _tag: "Note", text: `You go back to Free when ${planTitle(billing.plan)} ends, unless you pay again.` }
  }
  if (billing.plan === plan) return { _tag: "Buy", plan, label: `Add a ${period} of ${planTitle(plan)}` }
  if (RANK[plan] > RANK[billing.plan]) {
    return {
      _tag: "Buy",
      plan,
      label: billing.plan === "free" ? `Get ${planTitle(plan)}` : `Upgrade to ${planTitle(plan)}`
    }
  }
  if (billing.next !== null) {
    return {
      _tag: "Note",
      text: `${planTitle(billing.next.plan)} starts on ${day(billing.next.from, timeZone)}, when ${
        planTitle(billing.plan)
      } ends.`
    }
  }
  return { _tag: "Buy", plan, label: `Switch to ${planTitle(plan)} when ${planTitle(billing.plan)} ends` }
}

/** A purchase's figures before Face ID, label and value: the price, any credit, what you pay now and when it runs. */
export const checkoutRows = (
  checkout: Pick<Checkout, "plan" | "period" | "price" | "credit" | "amount" | "from" | "until">,
  now: Date,
  timeZone: string
): ReadonlyArray<readonly [label: string, value: string]> => {
  const startsNow = DateTime.toEpochMillis(checkout.from) <= now.getTime() + 60_000
  return [
    [`${planTitle(checkout.plan)} for a ${checkout.period}`, money(checkout.price)],
    ...(checkout.credit > BigInt(0) ?
      [["Your current plan's unused part", `−${money(checkout.credit)}`] as const] :
      []),
    ["You pay now, in USDC", money(checkout.amount)],
    ["Starts", startsNow ? "Now" : day(checkout.from, timeZone)],
    ["Runs until", day(checkout.until, timeZone)]
  ]
}

const STATUS: Readonly<Record<Payment["status"], string>> = {
  pending: "On its way",
  paid: "Paid",
  failed: "Didn't go through"
}

/** One payment as your history lists it. */
export interface PaymentLine {
  readonly id: string
  readonly title: string
  readonly amount: string
  readonly detail: string
  readonly status: Payment["status"]
  readonly statusText: string
}

/** Your payments as the history lists them: "Plus for a month", "$9.00", "Tue 3 Dec to Fri 3 Jan, $4.50 credited". */
export const paymentLines = (payments: ReadonlyArray<Payment>, timeZone: string): ReadonlyArray<PaymentLine> =>
  payments.map((payment) => ({
    id: payment.id,
    title: `${planTitle(payment.plan)} for a ${payment.period}`,
    amount: money(payment.amount),
    detail: `${day(payment.from, timeZone)} to ${day(payment.until, timeZone)}${
      payment.credit > BigInt(0) ? `, ${money(payment.credit)} credited` : ""
    }`,
    status: payment.status,
    statusText: STATUS[payment.status]
  }))

/** What you traded in the activity's trades: the filled ones' cash, bought or sold. */
export const tradedOf = (items: ReadonlyArray<ActivityItem>): Usdc =>
  Usdc.make(
    items.reduce(
      (total, item) => item._tag === "Trade" && item.trade.status === "filled" ? total + item.trade.usdc : total,
      BigInt(0)
    )
  )

/** Why a purchase couldn't be prepared: too little cash (with how much there is), a change on its way, Base. */
export const checkoutProblem = (error: unknown): { readonly text: string; readonly addCash: boolean } => {
  if (error instanceof InsufficientCash) {
    return {
      text: `You have ${money(error.available)} in cash, less than this costs. Add cash, then try again.`,
      addCash: true
    }
  }
  if (error instanceof Conflict) {
    return { text: "A payment for your plan is already on its way. Try again once it lands.", addCash: false }
  }
  if (error instanceof Unavailable) return { text: unavailableProblem(error), addCash: false }
  return { text: "We couldn't prepare the payment. Check your connection and try again.", addCash: false }
}
