// The panel's billing actions: put the account on a plan until a day, queue Plus after Pro, choose how the next
// payment sent ends, and move the newest payment to pending, paid or failed. The store's reconnect refetches the
// plan page, the usage and every limit that follows the plan.
import { Payment } from "@bluechip/domain/billing/Billing"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import * as DateTime from "effect/DateTime"
import { type ActionDef, defineAction } from "../../store.ts"
import { type PaymentOutcome, putOnPlan, queueDowngrade } from "../../world/billing.ts"

/** On `plan` now, as if paid, with `days` left; Free ends any paid plan. */
export const setPlan = defineAction("billing.plan", (world, plan, days) => {
  putOnPlan(world.plan.billing, plan as PlanName, Number(days), Date.now())
})

/** Plus paid to start when Pro ends. */
export const queuePlus = defineAction("billing.queue", (world) => {
  queueDowngrade(world.plan.billing, Date.now())
})

/** How the next payment sent ends. */
export const setPaymentOutcome = defineAction("billing.outcome", (world, outcome) => {
  world.plan.billing.outcome = outcome as PaymentOutcome
})

/** The newest payment, pending, paid (its amount leaves your cash) or failed. */
export const settleNewest = defineAction("billing.settle", (world, status) => {
  const { billing } = world.plan
  const newest = billing.payments.toSorted((a, b) =>
    DateTime.toEpochMillis(b.createdAt) - DateTime.toEpochMillis(a.createdAt)
  )[0]
  if (newest === undefined || newest.status === status) return

  const paid = status === "paid"
  if (paid) world.market.cash -= newest.amount
  if (newest.status === "paid") world.market.cash += newest.amount
  billing.payments = billing.payments.map((each) =>
    each.id === newest.id ?
      new Payment({ ...each, status: status as Payment["status"], paidAt: paid ? DateTime.nowUnsafe() : null }) :
      each
  )
})

export const BILLING_ACTIONS: ReadonlyArray<ActionDef> = [setPlan, queuePlus, setPaymentOutcome, settleNewest].map(
  (action) => action.def
)
