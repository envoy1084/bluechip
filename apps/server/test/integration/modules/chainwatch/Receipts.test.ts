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
import { ChainFacts } from "../../../../src/modules/chainwatch/ChainFacts.ts"
import { Receipts } from "../../../../src/modules/chainwatch/Receipts.ts"
import { AccountBalances } from "../../../../src/modules/portfolio/AccountBalances.ts"
import { Namera } from "../../../../src/platform/namera/Namera.ts"
import { nvdaAgent } from "../../../fixtures/Specs.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

const NVDA_POOL = localDeployment.stocks.find((stock) => stock.symbol === "NVDA")!.pool!.address

const ReceiptsConfig = Layer.unwrap(Effect.gen(function*() {
  const devnet = yield* Devnet
  return ConfigProvider.layer(ConfigProvider.fromEnvRecord({ BUNDLER_URL: devnet.bundlerUrl, CONFIRMATIONS: "0" }))
}))

layer(
  Layer.mergeAll(Receipts.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(ChainFacts.layer.pipe(Layer.provide(AccountBalances.layer)), Namera.layer)),
    Layer.provideMerge(TestEventLog),
    Layer.provide(ReceiptsConfig),
    Layer.provideMerge(DevnetTest.layer)
  ),
  { excludeTestServices: true } // The bundler's receipt is waited for on the real clock.
)("Receipts", (it) => {
  describe("await", () => {
    it.effect("an agent's buy: included once with its gas, price and calldata, asked twice", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const accounts = yield* TestAccounts
        const receipts = yield* Receipts
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({ spec: nvdaAgent, funds: { USDC: 200_000_000n } })
        const { userId } = yield* accounts.make(agent.account)
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 50_000_000n
        })
        const sent = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 50_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: 2n ** 40n
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        )

        const { included } = yield* receipts.await(sent.userOpHash)
        yield* receipts.await(sent.userOpHash)
        const facts = yield* accounts.factsOf(userId)

        assert.deepStrictEqual(
          { ...included, operationBytes: included.operationBytes > 0, bundleBytes: included.bundleBytes > 0 },
          {
            _tag: "UserOperationIncluded",
            userOpHash: sent.userOpHash.toLowerCase(),
            nonceKey: sent.nonce >> 64n,
            nonceSequence: sent.nonce & (2n ** 64n - 1n),
            success: true,
            actualGasUsed: sent.actualGasUsed,
            actualGasCost: sent.actualGasCost,
            effectiveGasPrice: sent.receipt.effectiveGasPrice,
            l1Fee: included.l1Fee,
            operationBytes: true,
            bundleBytes: true,
            txHash: sent.receipt.transactionHash.toLowerCase(),
            blockNumber: sent.receipt.blockNumber
          }
        )
        assert.isTrue(included.operationBytes < included.bundleBytes)
        assert.deepStrictEqual(facts.map((row) => [row.kind, row.txHash]), [
          ["userOperation", sent.receipt.transactionHash.toLowerCase()]
        ])
      }).pipe(Effect.scoped))
  })
})
