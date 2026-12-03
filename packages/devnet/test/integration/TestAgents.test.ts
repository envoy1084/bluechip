import { ChainClient } from "@bluechip/chain/ChainClient"
import { feedOf } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { aggregatorCalls, feeCall, pathCalls, singleCalls } from "@bluechip/chain/market/Calls"
import { guardedCallGas } from "@bluechip/chain/market/Gas"
import { quoteExactIn, quotePath } from "@bluechip/chain/market/Quotes"
import { kyberRoute, zeroExQuote } from "@bluechip/devnet/Aggregators"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { readFeed } from "@bluechip/devnet/Feeds"
import { TestAgents } from "@bluechip/devnet/TestAgents"
import { balanceOf } from "@bluechip/devnet/Tokens"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Effect from "effect/Effect"
import * as Struct from "effect/Struct"
import { isAddressEqual } from "viem"
import { agentSpec } from "../fixtures/Specs.ts"

const DEADLINE = 2n ** 40n
const NVDA_POOL = localDeployment.stocks.find((stock) => stock.symbol === "NVDA")!.pool!.address
const AAPL_FEED = feedOf(localDeployment.stocks.find((stock) => stock.symbol === "AAPL")!)!

// Agents' operations through the worker's Alto in safe mode, which traces validation against ERC-7562 as the shared
// mempool does: `TradeGuard` reads each agent's configuration from its data contract there.
layer(DevnetTest.layer, { timeout: "60 seconds" })("TestAgents", (it) => {
  describe("an agent's trade", () => {
    it.effect("a buy in NVDA's pool fills at its quote", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 100_000_000n
        })

        const receipt = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        )

        assert.isTrue(receipt.success)
        assert.strictEqual(yield* balanceOf(devnet.anvil, localDeployment, agent.account, "NVDA"), quoted)
      }))

    it.effect("a buy of MSTR along a path through cbBTC", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["MSTR"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const path = ["USDC", "cbBTC", "MSTR"] as const
        const quoted = yield* quotePath(chain, path, 100_000_000n)

        yield* agent.send(
          pathCalls(localDeployment, {
            path,
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["path"], "traded") }
        )

        assert.strictEqual(yield* balanceOf(devnet.anvil, localDeployment, agent.account, "MSTR"), quoted)
      }))

    it.effect.each(["kyber", "zeroEx"] as const)("a buy through %s's stand-in", (venue) =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          // An agent on an aggregator carries a slippage budget: the guard requires it.
          spec: agentSpec({
            stocks: ["NVDA"],
            venues: [venue],
            rules: [{ id: "slippageBudget", config: { budgetUsdc: Usdc.make(50_000_000n) } }]
          }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 100_000_000n
        })
        const swap = {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 100_000_000n,
          minOut: (quoted * 99n) / 100n,
          recipient: agent.account
        } as const

        yield* agent.send(
          aggregatorCalls(localDeployment, {
            venue,
            tokenIn: "USDC",
            amountIn: 100_000_000n,
            data: venue === "kyber" ? kyberRoute(localDeployment, swap) : zeroExQuote(localDeployment, swap)
          }),
          { callGasLimit: guardedCallGas([venue], "traded") }
        )

        assert.strictEqual(yield* balanceOf(devnet.anvil, localDeployment, agent.account, "NVDA"), quoted)
      }))

    it.effect("gas paid in USDC through Circle's paymaster, with the permit the session allows", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 100_000_000n
        })

        const receipt = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "traded"), gas: "circle" }
        )

        assert.isTrue(isAddressEqual(receipt.paymaster!, localDeployment.gas.circlePaymaster!))
      }))

    it.effect("a buy ending with its fee: the fee reaches the deployment's recipient", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 100_000_000n
        })
        const before = yield* balanceOf(devnet.anvil, localDeployment, localDeployment.fee.recipient, "USDC")

        yield* agent.send(
          [
            ...singleCalls(localDeployment, {
              tokenIn: "USDC",
              tokenOut: "NVDA",
              amountIn: 100_000_000n,
              minOut: (quoted * 99n) / 100n,
              recipient: agent.account,
              deadline: DEADLINE
            }),
            // The catalog's most: 0.5% of the $100 spent.
            feeCall(localDeployment, 500_000n)
          ],
          { callGasLimit: guardedCallGas(["single"], "traded") }
        )

        assert.deepStrictEqual(
          [
            yield* balanceOf(devnet.anvil, localDeployment, agent.account, "USDC"),
            (yield* balanceOf(devnet.anvil, localDeployment, localDeployment.fee.recipient, "USDC")) - before
          ],
          [899_500_000n, 500_000n]
        )
      }))

    it.effect("a switch pays its fee from cash", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA", "MSTR"], venues: ["pools"] }),
          funds: { USDC: 1_000_000n, NVDA: 100_000_000n }
        })
        const path = ["NVDA", "USDC", "MSTR"] as const
        const quoted = yield* quotePath(chain, path, 100_000_000n)

        yield* agent.send(
          [
            ...pathCalls(localDeployment, {
              path,
              amountIn: 100_000_000n,
              minOut: (quoted * 99n) / 100n,
              recipient: agent.account,
              deadline: DEADLINE
            }),
            feeCall(localDeployment, 10_000n)
          ],
          { callGasLimit: guardedCallGas(["switch"], "traded") }
        )

        assert.deepStrictEqual(
          [
            yield* balanceOf(devnet.anvil, localDeployment, agent.account, "USDC"),
            yield* balanceOf(devnet.anvil, localDeployment, agent.account, "MSTR")
          ],
          [990_000n, quoted]
        )
      }))

    it.effect("a sale while another held stock's feed is days old", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          // A cap that never binds puts it in the portfolio scope: every stock it holds is valued.
          spec: agentSpec({
            stocks: ["NVDA"],
            venues: ["pools"],
            rules: [{ id: "stockCap", config: { maxBps: 10_000 } }]
          }),
          funds: { USDC: 1_000_000_000n, NVDA: 100_000_000n, AAPL: 100_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.stocks.find((stock) => stock.symbol === "NVDA")!.token,
          amountIn: 100_000_000n
        })
        const aapl = yield* readFeed(devnet.anvil, AAPL_FEED)

        const receipt = yield* devnet.setPrice("AAPL", aapl, { ageSeconds: 5 * 24 * 60 * 60 }).pipe(
          Effect.andThen(agent.send(
            singleCalls(localDeployment, {
              tokenIn: "NVDA",
              tokenOut: "USDC",
              amountIn: 100_000_000n,
              minOut: (quoted * 99n) / 100n,
              recipient: agent.account,
              deadline: DEADLINE
            }),
            { callGasLimit: guardedCallGas(["single"], "portfolio") }
          )),
          Effect.ensuring(Effect.orDie(devnet.setPrice("AAPL", aapl)))
        )

        assert.isTrue(receipt.success)
      }))

    it.effect("its lane is its nonce key", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          lane: 7,
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 50_000_000n
        })

        const receipt = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 50_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        )

        assert.strictEqual(receipt.nonce >> 64n, Grant.laneNonceKey(7))
      }))

    it.effect("two agents of one account, each on its lane, sent at once: both land, each on its own sequence", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agents = yield* TestAgents
        yield* devnet.alignPools
        const first = yield* agents.make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          lane: 1,
          funds: { USDC: 1_000_000_000n }
        })
        const second = yield* agents.make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          lane: 2,
          on: first
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 20_000_000n
        })
        const buy = singleCalls(localDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 20_000_000n,
          minOut: (quoted * 98n) / 100n,
          recipient: first.account,
          deadline: DEADLINE
        })

        const receipts = yield* Effect.all(
          [first, second].map((agent) => agent.send(buy, { callGasLimit: guardedCallGas(["single"], "traded") })),
          { concurrency: "unbounded" }
        )

        assert.strictEqual(second.account, first.account)
        assert.deepStrictEqual(
          receipts.map((receipt) => [receipt.success, receipt.nonce >> 64n, receipt.nonce & 0xffffffffffffffffn]),
          [
            [true, Grant.laneNonceKey(1), 0n],
            [true, Grant.laneNonceKey(2), 0n]
          ]
        )
      }))
  })

  describe("refusals", () => {
    it.effect("over its most at once: TradeGuard refuses it in validation", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"], maxPerTrade: 100_000_000n }),
          funds: { USDC: 1_000_000_000n }
        })

        const refusal = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 200_000_000n,
            minOut: 1n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual({
          ...Struct.pick(refusal, ["_tag", "policy", "error", "stock"]),
          message: refusal.message
        }, {
          _tag: "AgentRefused",
          policy: "trade",
          error: null,
          stock: null,
          message:
            "Not a trade it may make: another stock or venue, the other direction, or over its most at once or a day."
        })
      }))

    it.effect("over its stock cap: TradeGuard refuses it in execution", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({
            stocks: ["NVDA"],
            venues: ["pools"],
            rules: [{ id: "stockCap", config: { maxBps: 1000 } }]
          }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 400_000_000n
        })

        const refusal = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 400_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "portfolio") }
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual({
          ...Struct.pick(refusal, ["_tag", "policy", "error", "stock"]),
          message: refusal.message
        }, {
          _tag: "AgentRefused",
          policy: "stockCap",
          error: "OverStockCap",
          stock: "NVDA",
          message: "Would put too much of your money in NVDA."
        })
      }))

    it.effect("a fee over the catalog's most: TradeGuard refuses it in execution", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quoteExactIn(chain, {
          pool: NVDA_POOL,
          tokenIn: localDeployment.usdc,
          amountIn: 100_000_000n
        })

        const refusal = yield* agent.send(
          [
            ...singleCalls(localDeployment, {
              tokenIn: "USDC",
              tokenOut: "NVDA",
              amountIn: 100_000_000n,
              minOut: (quoted * 99n) / 100n,
              recipient: agent.account,
              deadline: DEADLINE
            }),
            feeCall(localDeployment, 500_001n)
          ],
          { callGasLimit: guardedCallGas(["single"], "traded") }
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual(Struct.pick(refusal, ["_tag", "policy", "error", "stock"]), {
          _tag: "AgentRefused",
          policy: "trade",
          error: "OverFee",
          stock: null
        })
      }))

    it.effect("a key sending on another lane than its agent's: TradeGuard refuses it in validation", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          lane: 3,
          sendsOn: 4,
          funds: { USDC: 1_000_000_000n }
        })

        const refusal = yield* agent.send(
          singleCalls(localDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 50_000_000n,
            minOut: 1n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          { callGasLimit: guardedCallGas(["single"], "traded") }
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual(Struct.pick(refusal, ["_tag", "policy", "error"]), {
          _tag: "AgentRefused",
          policy: "trade",
          error: null
        })
      }))
  })
})
