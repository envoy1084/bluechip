import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment, deploymentOf } from "@bluechip/chain/ChainDeployment"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { encodeAbiParameters, encodeEventTopics, erc20Abi, type Log } from "viem"
import { entryPoint07Abi } from "viem/account-abstraction"
import { Analytics } from "../../../../src/modules/analytics/Analytics.ts"
import { GasPolicy, sponsorshipConfig } from "../../../../src/modules/gas/GasPolicy.ts"
import { Entitlements } from "../../../../src/modules/plans/Entitlements.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { Switches } from "../../../../src/platform/switches/Switches.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// An operation of 300,000 gas in a bundle of 600,000 at 0.006 gwei, a quarter of its 4 gwei L1 fee by calldata, that
// cost the account (or a paymaster) 0.000002 ETH; ETH at $3,000.
const INCLUDED = {
  _tag: "UserOperationIncluded",
  userOpHash: "",
  nonceKey: 0n,
  nonceSequence: 0n,
  success: true,
  actualGasUsed: 300_000n,
  actualGasCost: 2_000_000_000_000n,
  effectiveGasPrice: 6_000_000n,
  l1Fee: 4_000_000_000n,
  operationBytes: 1_000,
  bundleBytes: 4_000,
  txHash: `0x${"cd".repeat(32)}`,
  blockNumber: 1n
} as const
const BUNDLE = { gasUsed: 500_000n, operationsGasUsed: 600_000n, logs: [] }
const ETH_USD = 300_000_000_000n
const ENTRY_POINT = "0x0000000071727De22E5E9d8BAf0edAc6f37da032"

// `free`'s $2 month, a $500 day; Base's deployment, where Circle's paymaster takes USDC, and Alchemy sponsoring.
layer(
  Layer.mergeAll(GasPolicy.layer, TestAccounts.layer).pipe(
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({ SPONSORED_GAS_USD_DAY: "500", GAS_SPONSORSHIP: "alchemy-bso" })
      )
    ),
    Layer.provideMerge(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(Layer.mergeAll(
      ChainDeployment.layerFor("local"),
      // Never read here: a hold's price (`maxUsd`) is the only thing that reads the chain.
      Layer.succeed(ChainClient, ChainClient.make("local", "http://127.0.0.1:9"))
    )),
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

        const first = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 0.75, until })
        const second = yield* gas.decide({ userId, key: `${userId}:b`, kind: "trade", maxUsd: 0.75, until })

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
        yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 0.75, until })

        const again = yield* gas.decide({ userId, key: `${userId}:a`, kind: "trade", maxUsd: 0.75, until })

        assert.deepStrictEqual(again, { _tag: "Pay", payer: "sponsored" })
      }))
  })

  describe("GAS_SPONSORSHIP", () => {
    it.effect("a value it doesn't know: refused at start, not taken as none", () =>
      Effect.gen(function*() {
        const failed = yield* Effect.flip(Effect.gen(function*() {
          return yield* sponsorshipConfig
        })).pipe(
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ GAS_SPONSORSHIP: "alchemy" })))
        )

        assert.deepStrictEqual(failed._tag, "ConfigError")
      }))
  })

  describe("record", () => {
    it.effect("sponsored by Alchemy's bundler: its share of the bundle and the fee, counted, GasPaid written", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy

        const recorded = yield* gas.record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: BUNDLE,
          ethUsd: ETH_USD
        })
        const setting = yield* gas.setting(userId)
        const events = yield* (yield* EventLog).read({ userId, types: ["GasPaid"], limit: 10 })

        assert.deepStrictEqual(recorded, { payer: "sponsored", wei: 1_621_080_000_000n, usdc: null, usd: 0.0048 })
        assert.deepStrictEqual(setting.sponsored.usedUsd, 0.0048)
        assert.deepStrictEqual(events.map((envelope) => envelope.event), [{
          _tag: "GasPaid",
          userOpHash: hash,
          payer: "sponsored",
          usd: 0.0048,
          gasUsed: 300_000n
        }])
      }))

    it.effect("the same receipt recorded twice: counted once, one GasPaid", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy
        const operation = {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: BUNDLE,
          ethUsd: ETH_USD
        }

        yield* gas.record(yield* Database, operation)
        const again = yield* gas.record(yield* Database, operation)
        const setting = yield* gas.setting(userId)
        const events = yield* (yield* EventLog).read({ userId, types: ["GasPaid"], limit: 10 })

        assert.deepStrictEqual(again, { payer: "sponsored", wei: 1_621_080_000_000n, usdc: null, usd: 0.0048 })
        assert.deepStrictEqual(setting.sponsored.usedUsd, 0.0048)
        assert.deepStrictEqual(events.length, 1)
      }))

    it.effect("paid through Circle's paymaster: the USDC it took, on the cash meter", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "usdc")
        const gas = yield* GasPolicy
        const circle = deploymentOf("local").gas.circlePaymaster!

        const recorded = yield* gas.record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          // Circle's charge in the bundle's validation, then the operation's run.
          bundle: {
            ...BUNDLE,
            logs: [
              {
                address: deploymentOf("local").usdc,
                topics: encodeEventTopics({
                  abi: erc20Abi,
                  eventName: "Transfer",
                  args: { from: address, to: circle }
                }) as Log["topics"],
                data: encodeAbiParameters([{ type: "uint256" }], [61_200n])
              },
              {
                address: ENTRY_POINT,
                topics: encodeEventTopics({ abi: entryPoint07Abi, eventName: "BeforeExecution" }) as Log["topics"],
                data: "0x" as const
              },
              {
                address: ENTRY_POINT,
                topics: encodeEventTopics({
                  abi: entryPoint07Abi,
                  eventName: "UserOperationEvent",
                  args: { userOpHash: hash, sender: address, paymaster: circle }
                }) as Log["topics"],
                data: encodeAbiParameters([{ type: "uint256" }, { type: "bool" }, { type: "uint256" }, {
                  type: "uint256"
                }], [0n, true, 0n, 0n])
              }
            ].map((log, logIndex) =>
              ({
                ...log,
                blockHash: null,
                blockNumber: null,
                logIndex,
                transactionHash: null,
                transactionIndex: null,
                removed: false
              }) as Log
            )
          },
          ethUsd: ETH_USD
        })
        const used = yield* (yield* Entitlements).used(userId, "gas.usdcUsd")

        assert.deepStrictEqual(recorded, { payer: "usdc", wei: 2_000_000_000_000n, usdc: 61_200n, usd: 0.0612 })
        assert.deepStrictEqual(used, 0.0612)
      }))

    it.effect("ETH's price unknown: its dollars unknown, counted on nothing until the bill", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy

        const recorded = yield* gas.record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: BUNDLE,
          ethUsd: null
        })
        const setting = yield* gas.setting(userId)

        assert.deepStrictEqual(recorded.usd, null)
        assert.deepStrictEqual(setting.sponsored.usedUsd, 0)
      }))
  })

  describe("billed", () => {
    it.effect("an operation whose dollars were known: the bill beside them, the meter as it was", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy
        yield* gas.record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: BUNDLE,
          ethUsd: ETH_USD
        })

        const billed = yield* gas.billed(hash, 0.0052)
        const setting = yield* gas.setting(userId)

        assert.deepStrictEqual([billed, setting.sponsored.usedUsd], [{ recordedUsd: 0.0048 }, 0.0048])
      }))

    it.effect("an operation whose dollars weren't known: counted at the bill", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy
        yield* gas.record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: BUNDLE,
          ethUsd: null
        })

        const billed = yield* gas.billed(hash, 0.0052)
        const setting = yield* gas.setting(userId)

        assert.deepStrictEqual([billed, setting.sponsored.usedUsd], [{ recordedUsd: null }, 0.0052])
      }))

    it.effect("a bill twice, or for an operation that isn't bluechip's: nothing more", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        const gas = yield* GasPolicy
        yield* gas.billed(hash, 0.0052)

        const again = yield* gas.billed(hash, 0.0052)
        const stranger = yield* gas.billed(`0x${"ef".repeat(32)}`, 0.01)

        assert.deepStrictEqual([again, stranger], [null, null])
      }))
  })

  describe("setting", () => {
    it.effect("a new user: sponsored first, every mode offered, nothing used", () =>
      Effect.gen(function*() {
        const { userId } = yield* (yield* TestAccounts).make()

        const setting = yield* (yield* GasPolicy).setting(userId)

        assert.deepStrictEqual(
          [setting.mode, setting.modes, setting.sponsored.usedUsd, setting.sponsored.limitUsd],
          ["sponsoredFirst", ["sponsoredFirst", "usdcOnly", "sponsoredOnly"], 0, 1]
        )
      }))
  })
})

layer(
  GasPolicy.layer.pipe(
    Layer.provideMerge(TestAccounts.layer),
    Layer.provide(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(Layer.mergeAll(
      ChainDeployment.layerFor("sepolia"),
      // Never read here: a hold's price (`maxUsd`) is the only thing that reads the chain.
      Layer.succeed(ChainClient, ChainClient.make("sepolia", "http://127.0.0.1:9"))
    )),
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

layer(
  Layer.mergeAll(GasPolicy.layer, TestAccounts.layer).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ GAS_SPONSORSHIP: "alchemy-paymaster" }))),
    Layer.provideMerge(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(Layer.mergeAll(
      ChainDeployment.layerFor("local"),
      // Never read here: a hold's price (`maxUsd`) is the only thing that reads the chain.
      Layer.succeed(ChainClient, ChainClient.make("local", "http://127.0.0.1:9"))
    )),
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop))
  )
)("GasPolicy sponsoring through Alchemy's paymaster", (it) => {
  it.effect("record: what the paymaster paid and the fee, counted as sponsored", () =>
    Effect.gen(function*() {
      const accounts = yield* TestAccounts
      const { address, userId } = yield* accounts.make()
      const { hash } = yield* accounts.operation(userId, "sponsored")
      const gas = yield* GasPolicy

      const recorded = yield* gas.record(yield* Database, {
        userId,
        key: hash,
        account: address as Address,
        included: { ...INCLUDED, userOpHash: hash },
        bundle: BUNDLE,
        ethUsd: ETH_USD
      })
      const setting = yield* gas.setting(userId)

      assert.deepStrictEqual(recorded, { payer: "sponsored", wei: 2_160_000_000_000n, usdc: null, usd: 0.0064 })
      assert.deepStrictEqual(setting.sponsored.usedUsd, 0.0064)
    }))
})

layer(
  Layer.mergeAll(GasPolicy.layer, TestAccounts.layer).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ GAS_SPONSORSHIP: "none" }))),
    Layer.provideMerge(Layer.mergeAll(Switches.layer, Entitlements.layer)),
    Layer.provide(Layer.mergeAll(
      ChainDeployment.layerFor("local"),
      // Never read here: a hold's price (`maxUsd`) is the only thing that reads the chain.
      Layer.succeed(ChainClient, ChainClient.make("local", "http://127.0.0.1:9"))
    )),
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop))
  )
)("GasPolicy with nothing sponsoring", (it) => {
  it.effect("record: a sponsored operation was the account's own ETH, on no meter", () =>
    Effect.gen(function*() {
      const accounts = yield* TestAccounts
      const { address, userId } = yield* accounts.make()
      const { hash } = yield* accounts.operation(userId, "sponsored")
      const gas = yield* GasPolicy

      const recorded = yield* gas.record(yield* Database, {
        userId,
        key: hash,
        account: address as Address,
        included: { ...INCLUDED, userOpHash: hash },
        bundle: BUNDLE,
        ethUsd: ETH_USD
      })
      const entitlements = yield* Entitlements
      const used = [
        yield* entitlements.used(userId, "gas.sponsoredUsd"),
        yield* entitlements.used(userId, "gas.usdcUsd")
      ]

      assert.deepStrictEqual(recorded, { payer: "account", wei: 2_000_000_000_000n, usdc: null, usd: 0.006 })
      assert.deepStrictEqual(used, [0, 0])
    }))
})
