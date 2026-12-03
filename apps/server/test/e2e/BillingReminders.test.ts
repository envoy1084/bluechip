import { Devnet } from "@bluechip/devnet/Devnet"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { Notifications } from "../../src/modules/notifications/Notifications.ts"
import { Reminders } from "../../src/modules/notifications/Reminders.ts"
import { Entitlements } from "../../src/modules/plans/Entitlements.ts"
import { TestClocks } from "../utils/TestClocks.ts"
import { TestServerIsolated } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// A devnet of the file's own: its clocks move a month ahead, which the worker's shared chain must never do.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServerIsolated("cluster_e2e_billing_reminders"))), {
  excludeTestServices: true, // The payment lands, and the clocks move, on the real clock.
  timeout: "120 seconds"
})("a paid plan ending", (it) => {
  describe("Reminders.remind", () => {
    it.effect("a month of Plus: told a week before it ends, then once it has ended, back on Free", () =>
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
        yield* user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments[0]?.status === "paid",
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        const clocks = yield* TestClocks
        const reminders = yield* Reminders

        yield* clocks.moveAhead(25 * 24 * 60 * 60)
        yield* reminders.remind({ userId: user.id })
        yield* reminders.remind({ userId: user.id })
        yield* clocks.moveAhead(32 * 24 * 60 * 60)
        yield* reminders.remind({ userId: user.id })
        // The user's own session ended too, a month in: what was told is read as bluechip holds it.
        const told = yield* (yield* Notifications).list(user.id, {})
        // Entitlements are cached for a minute: a lapse shows within one, here at once.
        const entitlements = yield* Entitlements
        yield* entitlements.invalidate(user.id)
        const plan = yield* entitlements.resolve(user.id)

        assert.deepStrictEqual(
          told.items.filter((item) => item.kind.startsWith("plan")).map((item) => item.title).reverse(),
          ["Plus ends in a week", "Plus ended"]
        )
        assert.strictEqual(plan.plan.name, "free")
      }))
  })
})
