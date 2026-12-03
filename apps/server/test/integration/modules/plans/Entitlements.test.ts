import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { assert, describe, layer } from "@effect/vitest"
import { and, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Analytics } from "../../../../src/modules/analytics/Analytics.ts"
import { Entitlements } from "../../../../src/modules/plans/Entitlements.ts"
import { usageCounters } from "../../../../src/modules/plans/tables.ts"
import { correctCounters } from "../../../../src/modules/plans/UsageCheck.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(
  Layer.mergeAll(Entitlements.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop, ChainDeployment.layerFor("local")))
  ),
  {
    excludeTestServices: true // Usage is kept by the real month: the events land in its partition.
  }
)("Entitlements", (it) => {
  describe("consume", () => {
    it.effect("the same fact twice: counted once", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const entitlements = yield* Entitlements

        yield* entitlements.consume(userId, "exports", 1, { fact: "request-1" })
        yield* entitlements.consume(userId, "exports", 1, { fact: "request-1" })

        assert.strictEqual(yield* entitlements.used(userId, "exports"), 1)
      }))

    it.effect("one past the limit: refused, nothing counted", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const entitlements = yield* Entitlements
        for (const n of [1, 2]) yield* entitlements.consume(userId, "exports", 1, { fact: `request-${n}` })

        const refused = yield* entitlements.consume(userId, "exports", 1, { fact: "request-3" }).pipe(Effect.flip)

        assert.deepStrictEqual([refused.key, refused.limit, refused.used], ["exports.perMonth", 2, 2])
        assert.strictEqual(yield* entitlements.used(userId, "exports"), 2)
      }))

    it.effect("what already happened, unlimited: counted past the limit", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const entitlements = yield* Entitlements

        yield* entitlements.consume(userId, "gas.sponsoredUsd", 2.5, { fact: "op-1", limited: false })

        assert.strictEqual(yield* entitlements.used(userId, "gas.sponsoredUsd"), 2.5)
      }))
  })

  describe("correctCounters", () => {
    it.effect("a counter out of step with its events: set back to them", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const entitlements = yield* Entitlements
        const db = yield* Database
        yield* entitlements.consume(userId, "exports", 1, { fact: "request-1" })
        yield* entitlements.consume(userId, "exports", 1, { fact: "request-2" })
        const month = DateTime.formatIso(yield* DateTime.now).slice(0, 7)
        yield* db.update(usageCounters).set({ total: 9 }).where(and(
          eq(usageCounters.userId, userId as `user_${string}`),
          eq(usageCounters.meter, "exports")
        ))

        yield* correctCounters([month])

        assert.strictEqual(yield* entitlements.used(userId, "exports"), 2)
      }))
  })
})
