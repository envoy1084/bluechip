import { Devnet } from "@bluechip/devnet/Devnet"
import type { Checkout } from "@bluechip/domain/billing/Billing"
import { Conflict, InsufficientCash } from "@bluechip/domain/Errors"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_billing"))), {
  excludeTestServices: true, // Payments land on the devnet on the real clock.
  timeout: "90 seconds"
})("paying for a plan", (it) => {
  describe("POST /api/billing/checkout, then POST /api/billing/checkout/:id/confirm", () => {
    it.effect("Plus for a month with Face ID: paid, and the plan is Plus at once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 50_000_000n)

        const checkout = yield* user.client.billing.checkout({
          payload: { requestId: crypto.randomUUID() as never, plan: "plus", period: "month" }
        })
        yield* user.client.billing.confirm({
          params: { id: checkout.id },
          payload: { credential: user.passkey.assert(checkout.options["challenge"] as string) }
        })
        const billing = yield* user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments[0]?.status !== "pending",
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        const plan = yield* user.client.plans.mine()

        assert.deepStrictEqual([checkout.price, checkout.credit, checkout.amount], [9_000_000n, 0n, 9_000_000n])
        assert.deepStrictEqual(
          [billing.plan, billing.payments.map((payment) => payment.status), plan.entitlements["agents.max"]],
          ["plus", ["paid"], 5]
        )
      }))

    it.effect("Pro during Plus: the unused part of Plus credited, Pro at once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 50_000_000n)
        const settled = user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments.every((payment) => payment.status !== "pending"),
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        for (const plan of ["plus", "pro"] as const) {
          const checkout = yield* user.client.billing.checkout({
            payload: { requestId: crypto.randomUUID() as never, plan, period: "month" }
          })
          yield* user.client.billing.confirm({
            params: { id: checkout.id },
            payload: { credential: user.passkey.assert(checkout.options["challenge"] as string) }
          })
          yield* settled
        }

        const billing = yield* settled
        const [pro] = billing.payments

        // Plus was paid seconds ago: nearly all of its $9 comes off Pro's $29.
        assert.deepStrictEqual([billing.plan, pro!.plan, pro!.credit > 8_990_000n], ["pro", "pro", true])
        assert.strictEqual(pro!.amount, Usdc.make(29_000_000n - pro!.credit))
      }))

    it.effect("409: a second Pro priced with the credit the first one took", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 50_000_000n)
        const settled = user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments.every((payment) => payment.status !== "pending"),
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        const buy = (plan: "plus" | "pro") =>
          user.client.billing.checkout({ payload: { requestId: crypto.randomUUID() as never, plan, period: "month" } })
        const confirm = (checkout: Checkout) =>
          user.client.billing.confirm({
            params: { id: checkout.id },
            payload: { credential: user.passkey.assert(checkout.options["challenge"] as string) }
          })
        yield* confirm(yield* buy("plus"))
        yield* settled

        const first = yield* buy("pro")
        const second = yield* buy("pro")
        yield* confirm(first)
        yield* settled
        const error = yield* confirm(second).pipe(Effect.flip)

        assert.deepStrictEqual([first.credit > 0n, second.credit > 0n], [true, true])
        assert.deepStrictEqual(error, new Conflict({ reason: "staleUpdate" }))
      }))

    it.effect("Plus during Pro: Pro stays, Plus starts when Pro ends", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 50_000_000n)
        const settled = user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments.every((payment) => payment.status !== "pending"),
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        for (const plan of ["pro", "plus"] as const) {
          const checkout = yield* user.client.billing.checkout({
            payload: { requestId: crypto.randomUUID() as never, plan, period: "month" }
          })
          yield* user.client.billing.confirm({
            params: { id: checkout.id },
            payload: { credential: user.passkey.assert(checkout.options["challenge"] as string) }
          })
          yield* settled
        }

        const billing = yield* settled

        assert.deepStrictEqual([billing.plan, billing.next?.plan, billing.next?.from], ["pro", "plus", billing.until])
      }))

    it.effect("the same request id twice: the same checkout", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 50_000_000n)
        const requestId = crypto.randomUUID() as never

        const first = yield* user.client.billing.checkout({ payload: { requestId, plan: "pro", period: "month" } })
        const second = yield* user.client.billing.checkout({ payload: { requestId, plan: "pro", period: "month" } })

        assert.strictEqual(second.id, first.id)
      }))

    it.effect("GET /api/billing after a $10 buy: what it traded in the last 30 days", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 50_000_000n)
        const request = yield* user.client.trades.prepare({
          payload: {
            requestId: crypto.randomUUID() as never,
            symbol: "NVDA",
            side: "buy",
            amount: { usdc: Usdc.make(10_000_000n) }
          }
        })
        const sent = yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        })
        const trade = yield* user.client.trades.trade({ params: { id: sent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "confirming" && current.status !== "sending",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        const billing = yield* user.client.billing.mine()

        assert.deepStrictEqual([trade.status, billing.traded], ["filled", trade.usdc])
      }))

    it.effect("Pro for a year with $10 in the account: refused, nothing prepared", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* Devnet).fund(user.account, "USDC", 10_000_000n)

        const refused = yield* user.client.billing.checkout({
          payload: { requestId: crypto.randomUUID() as never, plan: "pro", period: "year" }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new InsufficientCash({ available: Usdc.make(10_000_000n) }))
      }))
  })
})
