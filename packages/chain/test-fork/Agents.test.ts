// Agents on a fork of Base: a session locked through Namera's Smart Sessions with TradeGuard in both slots, the agent
// trading on its lane through Base's pools and KyberSwap's router, judged against Chainlink's feeds, and refused by its
// rules. Fills are compared with their quotes within 0.1% (`(filled - quoted) * 1000n / quoted` is 0): the pools' swap
// hook prices a swap a little differently a block later.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { currentContracts, sessionContracts } from "@bluechip/chain/Deployment"
import { baseDeployment, TREASURY_SAFE } from "@bluechip/chain/deployments/Base"
import { checkKyberRoute } from "@bluechip/chain/market/Aggregators"
import { aggregatorCalls, feeCall, pathCalls, singleCalls } from "@bluechip/chain/market/Calls"
import { quotePath } from "@bluechip/chain/market/Quotes"
import { simulateAsAgent } from "@bluechip/chain/policies/Simulate"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { softwarePasskey } from "@bluechip/devnet/Passkeys"
import { TestAgents } from "@bluechip/devnet/TestAgents"
import { balanceOf } from "@bluechip/devnet/Tokens"
import { Usdc } from "@bluechip/domain/market/Units"
import { buyOf, feeOn, legFees } from "@bluechip/domain/trading/Fees"
import { assert, describe, layer } from "@effect/vitest"
import * as SmartSession from "@namera-ai/contracts/SmartSession"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Session from "@namera-ai/sdk/Session"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import { keccak256, stringToHex } from "viem"
import kyberRoute from "./fixtures/kyber-buy-amzn.json" with { type: "json" }
import { agentSpec } from "./fixtures/Specs.ts"

const FEE_BPS = 30
const DEADLINE = 2n ** 40n
// Aerodrome's swap hook on Base reverts a swap ("IG") with less than about 250,000 gas left after it, more than the
// server's floor alone leaves (`OwnerTrades.test.ts`): these flows give ample gas, and one the gas the server gives.
const AMPLE = { callGasLimit: 3_000_000n }

layer(DevnetTest.layerFork, { timeout: "180 seconds" })("agents on Base", (it) => {
  describe("a session", () => {
    it.effect("locked by the owner's first operation: TradeGuard checks its operations, until its end", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const permissionId = Session.getPermissionId(agent.grant.session)

        const read = yield* chain.use("read the session", (client) =>
          Promise.all([
            client.readContract({
              address: SmartSession.addressV1,
              abi: SmartSession.abiV1,
              functionName: "isPermissionEnabled",
              args: [permissionId, agent.account]
            }),
            client.readContract({
              address: SmartSession.addressV1,
              abi: SmartSession.abiV1,
              functionName: "isUserOpPolicyEnabled",
              args: [agent.account, permissionId, currentContracts(baseDeployment).tradeGuard]
            })
          ]))

        assert.deepStrictEqual(read, [true, true])
      }))
  })

  describe("an agent's trade", () => {
    it.effect("a buy of NVDA in its pool with its fee: the shares quoted, the fee to the treasury", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const { amountIn, fee } = buyOf(Usdc.make(100_000_000n), FEE_BPS)
        const quoted = yield* quotePath(chain, ["USDC", "NVDA"], amountIn)
        const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

        const receipt = yield* agent.send([
          ...singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          feeCall(baseDeployment, fee)
        ], AMPLE)

        assert.deepStrictEqual(
          {
            lane: receipt.nonce >> 64n,
            usdc: yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "USDC"),
            nvda: ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "NVDA")) - quoted) * 1000n / quoted,
            fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
          },
          { lane: Grant.laneNonceKey(0), usdc: 900_000_000n, nvda: 0n, fee: 299_102n }
        )
      }))

    it.effect("a buy at the call gas simulateAsAgent gives it, as the server sends it", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quotePath(chain, ["USDC", "NVDA"], 100_000_000n)
        const calls = singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 100_000_000n,
          minOut: (quoted * 99n) / 100n,
          recipient: agent.account,
          deadline: DEADLINE
        })
        const decision = yield* simulateAsAgent(
          baseDeployment,
          sessionContracts(baseDeployment),
          agent.bundler,
          calls,
          {
            shapes: ["single"],
            scope: "traded"
          }
        )

        const receipt = yield* agent.send(calls, {
          callGasLimit: decision._tag === "Passes" ? decision.callGasLimit : 0n
        })

        assert.deepStrictEqual(
          {
            decision: decision._tag,
            landed: receipt.success,
            nvda: ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "NVDA")) - quoted) * 1000n / quoted
          },
          { decision: "Passes", landed: true, nvda: 0n }
        )
      }))

    it.effect("a buy of MSTR along a path through cbBTC", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["MSTR"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const path = ["USDC", "cbBTC", "MSTR"] as const
        const quoted = yield* quotePath(chain, path, 100_000_000n)

        yield* agent.send(
          pathCalls(baseDeployment, {
            path,
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          AMPLE
        )

        assert.strictEqual(
          ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "MSTR")) - quoted) * 1000n / quoted,
          0n
        )
      }))

    it.effect("a buy of AMZN through KyberSwap's router, on the route its API built at the fork's block", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["AMZN"], venues: ["kyber"] }),
          // The account the route was built for.
          owner: softwarePasskey(keccak256(stringToHex("bluechip fork suite: kyber owner"))),
          funds: { USDC: 1_000_000_000n }
        })
        const data = kyberRoute.data as `0x${string}`
        const amountOut = BigInt(kyberRoute.amountOut)
        const checked = checkKyberRoute(data, {
          tokenIn: baseDeployment.usdc,
          tokenOut: kyberRoute.tokenOut as `0x${string}`,
          amountIn: 100_000_000n,
          account: agent.account
        })

        yield* agent.send(
          aggregatorCalls(baseDeployment, { venue: "kyber", tokenIn: "USDC", amountIn: 100_000_000n, data }),
          AMPLE
        )

        assert.deepStrictEqual(
          {
            recipient: agent.account,
            checked: Result.isSuccess(checked),
            usdc: yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "USDC"),
            amzn: ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "AMZN")) - amountOut) * 200n /
              amountOut
          },
          { recipient: kyberRoute.recipient, checked: true, usdc: 900_000_000n, amzn: 0n }
        )
      }))

    it.effect("two agents of one account, each on its lane, sent at once: both land on their own sequences", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const agents = yield* TestAgents
        const first = yield* agents.make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
          lane: 1,
          funds: { USDC: 1_000_000_000n }
        })
        const second = yield* agents.make({
          spec: agentSpec({ stocks: ["AAPL"], venues: ["pools"] }),
          lane: 2,
          on: first
        })
        const nvda = yield* quotePath(chain, ["USDC", "NVDA"], 20_000_000n)
        const aapl = yield* quotePath(chain, ["USDC", "AAPL"], 20_000_000n)

        const receipts = yield* Effect.all([
          first.send(
            singleCalls(baseDeployment, {
              tokenIn: "USDC",
              tokenOut: "NVDA",
              amountIn: 20_000_000n,
              minOut: (nvda * 98n) / 100n,
              recipient: first.account,
              deadline: DEADLINE
            }),
            AMPLE
          ),
          second.send(
            singleCalls(baseDeployment, {
              tokenIn: "USDC",
              tokenOut: "AAPL",
              amountIn: 20_000_000n,
              minOut: (aapl * 98n) / 100n,
              recipient: first.account,
              deadline: DEADLINE
            }),
            AMPLE
          )
        ], { concurrency: "unbounded" })

        assert.deepStrictEqual(
          receipts.map((receipt) => [receipt.success, receipt.nonce >> 64n, receipt.nonce & 0xffffffffffffffffn]),
          [
            [true, Grant.laneNonceKey(1), 0n],
            [true, Grant.laneNonceKey(2), 0n]
          ]
        )
      }))

    it.effect("a switch from NVDA to AAPL, its fee paid from cash", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA", "AAPL"], venues: ["pools"] }),
          funds: { USDC: 110_000_000n }
        })
        yield* agent.owners.send(
          singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 100_000_000n,
            minOut: 1n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          AMPLE
        )
        const shares = yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "NVDA")
        const value = yield* quotePath(chain, ["NVDA", "USDC"], shares)
        const quoted = yield* quotePath(chain, ["NVDA", "USDC", "AAPL"], shares)
        const fee = feeOn(Usdc.make(value), FEE_BPS)

        yield* agent.send([
          ...pathCalls(baseDeployment, {
            path: ["NVDA", "USDC", "AAPL"],
            amountIn: shares,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          feeCall(baseDeployment, fee)
        ], AMPLE)

        assert.deepStrictEqual(
          {
            usdc: yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "USDC"),
            nvda: yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "NVDA"),
            aapl: ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "AAPL")) - quoted) * 1000n / quoted
          },
          { usdc: 10_000_000n - fee, nvda: 0n, aapl: 0n }
        )
      }))

    it.effect("a wave of two legs, NVDA and AAPL, in one operation with one fee call", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA", "AAPL"], venues: ["pools"] }),
          funds: { USDC: 1_000_000_000n }
        })
        const fees = legFees([
          { side: "buy", value: Usdc.make(60_000_000n), minOut: Usdc.make(0n) },
          { side: "buy", value: Usdc.make(40_000_000n), minOut: Usdc.make(0n) }
        ], FEE_BPS)
        const nvdaIn = 60_000_000n - fees[0]!
        const aaplIn = 40_000_000n - fees[1]!
        const nvda = yield* quotePath(chain, ["USDC", "NVDA"], nvdaIn)
        const aapl = yield* quotePath(chain, ["USDC", "AAPL"], aaplIn)
        const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

        yield* agent.send([
          ...singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: nvdaIn,
            minOut: (nvda * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          ...singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "AAPL",
            amountIn: aaplIn,
            minOut: (aapl * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          feeCall(baseDeployment, fees[0]! + fees[1]!)
        ], AMPLE)

        assert.deepStrictEqual(
          {
            usdc: yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "USDC"),
            shares: [
              ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "NVDA")) - nvda) * 1000n / nvda,
              ((yield* balanceOf(devnet.anvil, baseDeployment, agent.account, "AAPL")) - aapl) * 1000n / aapl
            ],
            fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
          },
          { usdc: 900_000_000n, shares: [0n, 0n], fee: 299_102n }
        )
      }))
  })

  describe("refusals", () => {
    it.effect("a buy over its day's cash: TradeGuard refuses it in validation", () =>
      Effect.gen(function*() {
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"], dailyBudget: 100_000_000n }),
          funds: { USDC: 1_000_000_000n }
        })

        const refusal = yield* agent.send(
          singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 150_000_000n,
            minOut: 1n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          AMPLE
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual(Struct.pick(refusal, ["_tag", "policy", "error", "stock"]), {
          _tag: "AgentRefused",
          policy: "trade",
          error: null,
          stock: null
        })
      }))

    it.effect("a buy over its stock cap: StandardRules refuses it in execution, valued at Chainlink's prices", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({
            stocks: ["NVDA"],
            venues: ["pools"],
            rules: [{ id: "stockCap", config: { maxBps: 1000 } }]
          }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quotePath(chain, ["USDC", "NVDA"], 400_000_000n)

        const refusal = yield* agent.send(
          singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 400_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          AMPLE
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual(Struct.pick(refusal, ["_tag", "policy", "error", "stock"]), {
          _tag: "AgentRefused",
          policy: "stockCap",
          error: "OverStockCap",
          stock: "NVDA"
        })
      }))

    it.effect("a buy losing more than its weekly loss limit: StandardRules refuses it in execution", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        // At the suite's block NVDA's pool is above Chainlink's price, so a buy pays more than its reference: a loss to
        // prices, judged as a sale's would be. (A sale there gains on Chainlink, so it can't show the limit.)
        const agent = yield* (yield* TestAgents).make({
          spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"], slippageBudget: 10_000n }),
          funds: { USDC: 1_000_000_000n }
        })
        const quoted = yield* quotePath(chain, ["USDC", "NVDA"], 100_000_000n)

        const refusal = yield* agent.send(
          singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: agent.account,
            deadline: DEADLINE
          }),
          AMPLE
        ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

        assert.deepStrictEqual(Struct.pick(refusal, ["_tag", "policy", "error", "stock"]), {
          _tag: "AgentRefused",
          policy: "slippageBudget",
          error: "OverSlippageBudget",
          stock: null
        })
      }))
  })
})
