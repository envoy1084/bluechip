import { ChainClient } from "@bluechip/chain/ChainClient"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { singleCalls } from "@bluechip/chain/market/Calls"
import { guardedCallGas } from "@bluechip/chain/market/Gas"
import { quoteExactIn } from "@bluechip/chain/market/Quotes"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { TestAgents } from "@bluechip/devnet/TestAgents"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as RateLimiter from "effect/persistence/RateLimiter"
import * as Ref from "effect/Ref"
import { ChainFacts } from "../../../../src/modules/chainwatch/ChainFacts.ts"
import { Receipts } from "../../../../src/modules/chainwatch/Receipts.ts"
import { Bundlers } from "../../../../src/modules/sending/Bundlers.ts"
import { Sender } from "../../../../src/modules/sending/Sender.ts"
import { Namera } from "../../../../src/platform/namera/Namera.ts"
import { outgoing } from "../../../fixtures/Operations.ts"
import { nvdaAgent } from "../../../fixtures/Specs.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(
  Layer.mergeAll(Sender.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(Bundlers.layer, Receipts.layer)),
    Layer.provideMerge(Layer.mergeAll(Namera.layer, ChainFacts.layer)),
    Layer.provide(RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory))),
    Layer.provideMerge(TestEventLog),
    Layer.provide(Layer.unwrap(Effect.gen(function*() {
      const devnet = yield* Devnet
      return ConfigProvider.layer(ConfigProvider.fromEnvRecord({
        BUNDLER_URL: devnet.bundlerUrl,
        CONFIRMATIONS: "0",
        SEND_SLOT_WAIT: "2 seconds"
      }))
    }))),
    Layer.provideMerge(DevnetTest.layer)
  ),
  { excludeTestServices: true } // A slot's wait and the bundler's receipt run on the real clock.
)("Sender", (it) => {
  describe("submit", () => {
    it.effect("the same operation twice: sent once", () =>
      Effect.gen(function*() {
        const { address, userId } = yield* (yield* TestAccounts).make()
        const sender = yield* Sender
        const sends = yield* Ref.make(0)
        const once = outgoing({ userId, account: address, n: 1 }, sends)

        yield* sender.submit(once)
        yield* sender.submit(once)

        assert.strictEqual(yield* Ref.get(sends), 1)
      }))

    it.effect("a fifth operation with four of its account's in flight: no slot frees, not sent", () =>
      Effect.gen(function*() {
        const { address, userId } = yield* (yield* TestAccounts).make()
        const sender = yield* Sender
        const sends = yield* Ref.make(0)
        for (const n of [1, 2, 3, 4]) yield* sender.submit(outgoing({ userId, account: address, n }, sends))

        const failed = yield* sender.submit(outgoing({ userId, account: address, n: 5 }, sends)).pipe(Effect.flip)

        assert.deepStrictEqual([failed.reason, yield* Ref.get(sends)], ["noSlot", 4])
      }))
  })

  describe("follow", () => {
    it.effect("an agent's buy: included, with what its gas cost", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({ spec: nvdaAgent, funds: { USDC: 100_000_000n } })
        yield* (yield* TestAccounts).make(agent.account)
        const quoted = yield* quoteExactIn(chain, {
          pool: localDeployment.stocks.find((stock) => stock.symbol === "NVDA")!.pool!.address,
          tokenIn: localDeployment.usdc,
          amountIn: 10_000_000n
        })
        const sent = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 10_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: 2n ** 40n
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        )

        const followed = yield* (yield* Sender).follow(sent.userOpHash)

        assert.deepStrictEqual(
          followed._tag === "Included" && [followed.included.success, followed.receipt.gas.wei === sent.actualGasCost],
          [true, true]
        )
      }))

    it.effect("an agent's buy paid in USDC through Circle: included, costing what the account paid", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({ spec: nvdaAgent, funds: { USDC: 100_000_000n } })
        yield* (yield* TestAccounts).make(agent.account)
        const quoted = yield* quoteExactIn(chain, {
          pool: localDeployment.stocks.find((stock) => stock.symbol === "NVDA")!.pool!.address,
          tokenIn: localDeployment.usdc,
          amountIn: 10_000_000n
        })
        const sent = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 10_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: 2n ** 40n
          }),
          { callGasLimit: guardedCallGas(["single"], "traded"), gas: "circle" }
        )

        const followed = yield* (yield* Sender).follow(sent.userOpHash)

        assert.deepStrictEqual(
          followed._tag === "Included" && [
            followed.included.success,
            followed.included.actualGasCost > 0n,
            followed.receipt.gas.wei === followed.included.actualGasCost
          ],
          [true, true, true]
        )
      }))
  })
})

// Port 9 (discard) answers nothing: the bundler is down.
layer(
  Layer.mergeAll(Sender.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(Bundlers.layer, Receipts.layer)),
    Layer.provideMerge(Layer.mergeAll(Namera.layer, ChainFacts.layer)),
    Layer.provide(RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory))),
    Layer.provideMerge(TestEventLog),
    Layer.provide(Layer.unwrap(Effect.gen(function*() {
      yield* Devnet
      return ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({ BUNDLER_URL: "http://127.0.0.1:9", CONFIRMATIONS: "0" })
      )
    }))),
    Layer.provideMerge(DevnetTest.layer)
  )
)("Sender with the bundler down", (it) => {
  it.effect("a trade: refused as the bundler being down, never sent", () =>
    Effect.gen(function*() {
      const { address, userId } = yield* (yield* TestAccounts).make()
      const sends = yield* Ref.make(0)

      const failed = yield* (yield* Sender).submit(outgoing({ userId, account: address, n: 1 }, sends)).pipe(
        Effect.flip
      )

      assert.deepStrictEqual([failed.reason, yield* Ref.get(sends)], ["bundlerDown", 0])
    }))

  it.effect("a safety operation: sent all the same", () =>
    Effect.gen(function*() {
      const { address, userId } = yield* (yield* TestAccounts).make()
      const sends = yield* Ref.make(0)

      yield* (yield* Sender).submit({
        ...outgoing({ userId, account: address, n: 1 }, sends),
        kind: "safety",
        priority: "safety"
      })

      assert.strictEqual(yield* Ref.get(sends), 1)
    }))
})
