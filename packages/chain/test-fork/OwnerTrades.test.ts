// Your own trades on a fork of Base, signed by your passkey: Base's stock tokens, Aerodrome's pools and USDC, each
// trade paying bluechip's fee (the free plan's 0.3%) to the treasury Safe in the operation's last call. Each fill is
// compared with its quote within 0.1% (`(filled - quoted) * 1000n / quoted` is 0): the pools' swap hook prices a swap
// a little differently a block later.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { baseDeployment, TREASURY_SAFE } from "@bluechip/chain/deployments/Base"
import { feeCall, pathCalls, singleCalls } from "@bluechip/chain/market/Calls"
import { SHAPE_GAS } from "@bluechip/chain/market/Gas"
import { quotePath } from "@bluechip/chain/market/Quotes"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { TestAccounts } from "@bluechip/devnet/TestAccounts"
import { balanceOf } from "@bluechip/devnet/Tokens"
import { Usdc } from "@bluechip/domain/market/Units"
import { buyOf, feeOn, legFees } from "@bluechip/domain/trading/Fees"
import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"

const FEE_BPS = 30
const DEADLINE = 2n ** 40n
// Aerodrome's swap hook on Base reverts a swap ("IG") with less than about 250,000 gas left after it. The server gives
// an owner's trade the bundler's estimate and 20,000, at least twice each leg's measured gas (`Trades.prepare`,
// `OwnerOperations.prepare`): that lands, but the floor alone doesn't (pinned below). The other flows give ample gas.
const AMPLE = { callGasLimit: 2_000_000n }
// "IG", Aerodrome's swap hook's revert.
const OUT_OF_GAS =
  "0x08c379a0000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000024947000000000000000000000000000000000000000000000000000000000000"

layer(DevnetTest.layerFork, { timeout: "120 seconds" })("your own trades on Base", (it) => {
  it.effect("a buy of $100 of NVDA in its own pool: the shares quoted, 0.3% to the treasury", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      const { amountIn, fee } = buyOf(Usdc.make(100_000_000n), FEE_BPS)
      const quoted = yield* quotePath(chain, ["USDC", "NVDA"], amountIn)
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      yield* account.send([
        ...singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn,
          minOut: (quoted * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ], AMPLE)

      assert.deepStrictEqual(
        {
          usdc: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"),
          nvda: ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA")) - quoted) * 1000n / quoted,
          fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
        },
        { usdc: 900_000_000n, nvda: 0n, fee: 299_102n }
      )
    }))

  it.effect.each(
    [
      ["GOOGL", ["USDC", "WETH", "GOOGL"]],
      ["MSTR", ["USDC", "cbBTC", "MSTR"]]
    ] as const
  )("a buy of 100 dollars of %s along a path through a hop token", ([stock, path]) =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      const { amountIn, fee } = buyOf(Usdc.make(100_000_000n), FEE_BPS)
      const quoted = yield* quotePath(chain, path, amountIn)
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      yield* account.send([
        ...pathCalls(baseDeployment, {
          path,
          amountIn,
          minOut: (quoted * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ], AMPLE)

      assert.deepStrictEqual(
        {
          usdc: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"),
          shares: ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, stock)) - quoted) * 1000n / quoted,
          fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
        },
        { usdc: 900_000_000n, shares: 0n, fee: 299_102n }
      )
    }))

  it.effect("a sale of every NVDA share: the cash quoted, less 0.3% of its minimum out to the treasury", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 100_000_000n } })
      yield* account.send(
        singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 100_000_000n,
          minOut: 1n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        AMPLE
      )
      const shares = yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA")
      const quoted = yield* quotePath(chain, ["NVDA", "USDC"], shares)
      const minOut = (quoted * 99n) / 100n
      const fee = feeOn(Usdc.make(minOut), FEE_BPS)
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      yield* account.send([
        ...singleCalls(baseDeployment, {
          tokenIn: "NVDA",
          tokenOut: "USDC",
          amountIn: shares,
          minOut,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ], AMPLE)

      assert.deepStrictEqual(
        {
          usdc: ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC")) + fee - quoted) * 1000n /
            quoted,
          nvda: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA"),
          fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
        },
        { usdc: 0n, nvda: 0n, fee }
      )
    }))

  it.effect("a switch from NVDA to AAPL through USDC, its fee paid from cash", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 110_000_000n } })
      yield* account.send(
        singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 100_000_000n,
          minOut: 1n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        AMPLE
      )
      const shares = yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA")
      const value = yield* quotePath(chain, ["NVDA", "USDC"], shares)
      const quoted = yield* quotePath(chain, ["NVDA", "USDC", "AAPL"], shares)
      const fee = feeOn(Usdc.make(value), FEE_BPS)
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      yield* account.send([
        ...pathCalls(baseDeployment, {
          path: ["NVDA", "USDC", "AAPL"],
          amountIn: shares,
          minOut: (quoted * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ], AMPLE)

      assert.deepStrictEqual(
        {
          usdc: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"),
          nvda: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA"),
          aapl: ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, "AAPL")) - quoted) * 1000n / quoted,
          fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
        },
        { usdc: 10_000_000n - fee, nvda: 0n, aapl: 0n, fee }
      )
    }))

  it.effect("buys of NVDA and AAPL as one operation, their fees in its last call", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      const legs = [
        { side: "buy", value: Usdc.make(60_000_000n), minOut: Usdc.make(0n) },
        { side: "buy", value: Usdc.make(40_000_000n), minOut: Usdc.make(0n) }
      ] as const
      const fees = legFees(legs, FEE_BPS)
      const nvdaIn = legs[0].value - fees[0]!
      const aaplIn = legs[1].value - fees[1]!
      const nvda = yield* quotePath(chain, ["USDC", "NVDA"], nvdaIn)
      const aapl = yield* quotePath(chain, ["USDC", "AAPL"], aaplIn)
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      yield* account.send([
        ...singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: nvdaIn,
          minOut: (nvda * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        ...singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "AAPL",
          amountIn: aaplIn,
          minOut: (aapl * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fees[0]! + fees[1]!)
      ], AMPLE)

      assert.deepStrictEqual(
        {
          fees,
          usdc: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"),
          shares: [
            ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA")) - nvda) * 1000n / nvda,
            ((yield* balanceOf(devnet.anvil, baseDeployment, account.account, "AAPL")) - aapl) * 1000n / aapl
          ],
          fee: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury
        },
        { fees: [179_461n, 119_641n], usdc: 900_000_000n, shares: [0n, 0n], fee: 299_102n }
      )
    }))

  it.effect("a buy at the call gas the server gives it (the estimate and 20,000, at least twice the swap's)", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      const { amountIn, fee } = buyOf(Usdc.make(100_000_000n), FEE_BPS)
      const quoted = yield* quotePath(chain, ["USDC", "NVDA"], amountIn)
      const calls = [
        ...singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn,
          minOut: (quoted * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ]
      const estimated = (yield* account.estimateCallGas(calls)) + 20_000n
      const floor = SHAPE_GAS.single * 2n

      const sent = yield* account.send(calls, { callGasLimit: estimated > floor ? estimated : floor }).pipe(
        Effect.as("landed"),
        Effect.catch((error) => Effect.succeed(String(error.cause) === OUT_OF_GAS ? "IG" : error.message))
      )

      assert.deepStrictEqual(
        { sent, nvda: (yield* balanceOf(devnet.anvil, baseDeployment, account.account, "NVDA")) === 0n },
        { sent: "landed", nvda: false }
      )
    }))

  it.effect("a buy at the server's call gas floor alone (twice a single swap's measured gas): the swap hook reverts", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      const { amountIn, fee } = buyOf(Usdc.make(100_000_000n), FEE_BPS)
      const quoted = yield* quotePath(chain, ["USDC", "NVDA"], amountIn)

      const error = yield* account.send([
        ...singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn,
          minOut: (quoted * 99n) / 100n,
          recipient: account.account,
          deadline: DEADLINE
        }),
        feeCall(baseDeployment, fee)
      ], { callGasLimit: SHAPE_GAS.single * 2n }).pipe(Effect.flip)

      assert.strictEqual(String(error.cause), OUT_OF_GAS)
    }))

  it.effect.skip(
    "a buy at the server's call gas floor alone lands (bug: the swap hook needs ~250k gas left after the swap, " +
      "SHAPE_GAS x2 leaves less, so the floor covers no short estimate)",
    () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
        const quoted = yield* quotePath(chain, ["USDC", "NVDA"], 100_000_000n)

        const receipt = yield* account.send(
          singleCalls(baseDeployment, {
            tokenIn: "USDC",
            tokenOut: "NVDA",
            amountIn: 100_000_000n,
            minOut: (quoted * 99n) / 100n,
            recipient: account.account,
            deadline: DEADLINE
          }),
          { callGasLimit: SHAPE_GAS.single * 2n }
        )

        assert.isTrue(receipt.success)
      })
  )
})
