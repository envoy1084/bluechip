// The mock API's billing: the plan paid for and every payment, a purchase priced by the domain's `termOf` and
// prepared for Face ID, then sent. It lands a few seconds later as god mode says (paid, still pending, or failed):
// paid, its amount leaves your cash and the plan follows, told by a live `plan` change.
import { BluechipApi } from "@bluechip/domain/Api"
import { Checkout, Payment, termOf } from "@bluechip/domain/billing/Billing"
import { Conflict, InsufficientCash, NotFound } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { EventId, PaymentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { portfolioChanged } from "../../world/account/changes.ts"
import { billingOf, checkoutId, paidTermOf } from "../../world/billing.ts"
import { previewId, previewUuid } from "../../world/ids.ts"
import type { World } from "../../world/World.ts"
import { Preview } from "../Preview.ts"
import { authenticationOptions, expiresSoon, landLater } from "./ceremonies.ts"

/** The live event that tells the app its plan and billing changed. */
const planChanged = (world: World): LiveEvent =>
  LiveEvent.cases.Changed.make({ eventId: previewUuid(world.plan.billing.nextId++) as EventId, areas: ["plan"] })

export const BillingHandlers = HttpApiBuilder.group(
  BluechipApi,
  "billing",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      // What the world's filled trades of the last 30 days spent or brought, as the server sums it.
      mine: () =>
        Effect.sync(() => {
          const since = Date.now() - 30 * 24 * 60 * 60 * 1000
          const traded = preview.world.market.trades.reduce(
            (total, { trade }) =>
              trade.status === "filled" && DateTime.toEpochMillis(trade.createdAt) >= since
                ? total + trade.usdc
                : total,
            BigInt(0)
          )
          return billingOf(preview.world.plan.billing, Date.now(), Usdc.make(traded))
        }),
      checkout: ({ payload }) =>
        Effect.gen(function*() {
          const { billing } = preview.world.plan
          const asked = billing.checkouts.find((each) => each.requestId === payload.requestId)
          if (asked !== undefined) return asked.checkout
          if (billing.payments.some((payment) => payment.status === "pending")) {
            return yield* new Conflict({ reason: "paymentPending" })
          }

          const now = DateTime.nowUnsafe()
          const term = termOf({ ...payload, now, paid: paidTermOf(billing, DateTime.toEpochMillis(now)) })
          const cash = preview.world.market.cash
          if (term.amount > cash) return yield* new InsufficientCash({ available: cash })

          const checkout = new Checkout({
            ...term,
            id: checkoutId(billing.nextId++),
            options: authenticationOptions(preview.world),
            plan: payload.plan,
            period: payload.period,
            deploysAccount: false,
            expiresAt: expiresSoon()
          })
          preview.update((world) => {
            world.plan.billing.checkouts.push({ requestId: payload.requestId, checkout })
          })
          return checkout
        }),
      confirm: ({ params }) =>
        Effect.gen(function*() {
          const asked = preview.world.plan.billing.checkouts.find((each) => each.checkout.id === params.id)
          if (asked === undefined) return yield* new NotFound({ resource: "signingRequest", id: params.id })

          const { checkout } = asked
          const payment = new Payment({
            plan: checkout.plan,
            period: checkout.period,
            price: checkout.price,
            credit: checkout.credit,
            amount: checkout.amount,
            from: checkout.from,
            until: checkout.until,
            id: previewId("payment", preview.world.plan.billing.nextId++) as PaymentId,
            status: "pending",
            createdAt: DateTime.nowUnsafe(),
            paidAt: null
          })
          const outcome = preview.world.plan.billing.outcome
          preview.update((world) => {
            const { billing } = world.plan
            billing.checkouts = billing.checkouts.filter((each) => each.checkout.id !== params.id)
            billing.payments = [payment, ...billing.payments]
          })
          preview.emit(planChanged(preview.world))

          if (outcome !== "pending") {
            yield* landLater(preview, (world) => {
              const { billing } = world.plan
              const sent = billing.payments.find((each) => each.id === payment.id)
              if (sent === undefined || sent.status !== "pending") return []
              const paid = outcome === "paid"
              billing.payments = billing.payments.map((each) =>
                each.id === payment.id ?
                  new Payment({
                    ...each,
                    status: outcome,
                    paidAt: paid ? DateTime.nowUnsafe() : null
                  }) :
                  each
              )
              if (paid) world.market.cash -= payment.amount
              return paid ? [planChanged(world), portfolioChanged()] : [planChanged(world)]
            })
          }
          return payment
        })
    })
  })
)
