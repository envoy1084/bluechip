import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Analytics } from "../../../../src/modules/analytics/Analytics.ts"
import { GasPolicy } from "../../../../src/modules/gas/GasPolicy.ts"
import { Entitlements } from "../../../../src/modules/plans/Entitlements.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { Switches } from "../../../../src/platform/switches/Switches.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// `free`'s $2 month, a $500 day; Base's deployment, where Circle's paymaster takes USDC.
layer(
  Layer.mergeAll(GasPolicy.layer, TestAccounts.layer).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ SPONSORED_GAS_USD_DAY: "500" }))),
    Layer.provideMerge(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(ChainDeployment.layerFor("local")),
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop))
  )
)("GasPolicy", (it) => {
  describe("decide", () => {
    it.effect("a trade with the month's budget left: sponsored", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const decision = yield* (yield* GasPolicy).decide({ userId, key: "op-1", kind: "trade", maxUsd: 0.2, until })

        assert.deepStrictEqual(decision, { _tag: "Pay", payer: "sponsored" })
      }))

    it.effect("two trades in flight past the budget together: the first sponsored, the second in USDC", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const gas = yield* GasPolicy
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const first = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 1.5, until })
        const second = yield* gas.decide({ userId, key: `${userId}:b`, kind: "trade", maxUsd: 1.5, until })

        assert.deepStrictEqual([first, second], [{ _tag: "Pay", payer: "sponsored" }, { _tag: "Pay", payer: "usdc" }])
      }))

    it.effect("sponsored only, the budget spent: waits for next month", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const gas = yield* GasPolicy
        yield* gas.change(userId, "sponsoredOnly")
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const decision = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 6, until })

        assert.deepStrictEqual(decision, {
          _tag: "Wait",
          reason: "sponsoredGas",
          until: DateTime.makeUnsafe("1970-02-01T00:00:00Z")
        })
      }))

    it.effect("USDC only: USDC, with the budget untouched", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const gas = yield* GasPolicy
        yield* gas.change(userId, "usdcOnly")
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const decision = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 0.2, until })

        assert.deepStrictEqual(decision, { _tag: "Pay", payer: "usdc" })
      }))

    it.effect("a safety operation over the budget: still sponsored", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const decision = yield* (yield* GasPolicy).decide({
          userId,
          key: `${userId}:a`,
          kind: "safety",
          maxUsd: 9,
          until
        })

        assert.deepStrictEqual(decision, { _tag: "Pay", payer: "sponsored" })
      }))

    it.effect("the same operation decided again: its own hold replaced, not added", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const gas = yield* GasPolicy
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })
        yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 1.5, until })

        const again = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 1.5, until })

        assert.deepStrictEqual(again, { _tag: "Pay", payer: "sponsored" })
      }))
  })

  describe("record", () => {
    it.effect("a sponsored operation's cost: counted in the month, its hold gone, GasPaid written", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()
        const gas = yield* GasPolicy
        const db = yield* Database
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })
        yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 1.5, until })

        yield* gas.record(db, {
          userId,
          key: `${userId}:a`,
          userOpHash: `0x${"ab".repeat(32)}`,
          payer: "sponsored",
          usd: 1.25,
          gasUsed: 277_249n
        })
        const setting = yield* gas.setting(userId)
        const next = yield* gas.decide({ userId, key: `${userId}:b`, kind: "trade", maxUsd: 0.75, until })
        const events = yield* (yield* EventLog).read({ userId, types: ["GasPaid"], limit: 10 })

        assert.deepStrictEqual(setting.sponsored.usedUsd, 1.25)
        assert.deepStrictEqual(next, { _tag: "Pay", payer: "sponsored" })
        assert.deepStrictEqual(events.map((envelope) => envelope.event), [{
          _tag: "GasPaid",
          userOpHash: `0x${"ab".repeat(32)}`,
          payer: "sponsored",
          usd: 1.25,
          gasUsed: 277_249n
        }])
      }))
  })

  describe("setting", () => {
    it.effect("a new user: sponsored first, every mode offered, nothing used", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()

        const setting = yield* (yield* GasPolicy).setting(userId)

        assert.deepStrictEqual(
          [setting.mode, setting.modes, setting.sponsored.usedUsd, setting.sponsored.limitUsd],
          ["sponsoredFirst", ["sponsoredFirst", "usdcOnly", "sponsoredOnly"], 0, 2]
        )
      }))
  })
})

layer(
  GasPolicy.layer.pipe(
    Layer.provideMerge(TestAccounts.layer),
    Layer.provide(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(ChainDeployment.layerFor("sepolia")),
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop))
  )
)("GasPolicy on paper money", (it) => {
  it.effect("setting: sponsored only, since Circle can't take paper's USDC", () =>
    Effect.gen(function*() {
      const { userId } = yield* (yield* TestAccounts).make()

      const setting = yield* (yield* GasPolicy).setting(userId)

      assert.deepStrictEqual(setting.modes, ["sponsoredOnly"])
    }))
})
