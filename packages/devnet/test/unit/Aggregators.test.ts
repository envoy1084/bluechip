import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { checkKyberRoute, checkZeroExQuote, kyberRouterAbi, zeroExAbi } from "@bluechip/chain/market/Aggregators"
import { kyberRoute, zeroExQuote } from "@bluechip/devnet/Aggregators"
import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"
import { decodeAbiParameters, decodeFunctionData } from "viem"

const local = deploymentOf("local")
const ACCOUNT = "0x00000000000000000000000000000000b1C0FfEE"
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const NVDA = "0xb20000000000000000000078ee7ce2fE4908108C"
// `SlipstreamLegs.Leg`: a path and the input it takes.
const COMPONENTS = [{ type: "bytes", name: "path" }, { type: "uint256", name: "amountIn" }] as const
const LEG = [{ type: "tuple", components: COMPONENTS }] as const
const LEGS = [{ type: "tuple[]", components: COMPONENTS }] as const

describe("kyberRoute", () => {
  it("a route TradePolicy reads as Kyber's: the account paid, the swap's tokens and amount", () => {
    const data = kyberRoute(local, {
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      minOut: 1n,
      recipient: ACCOUNT
    })

    assert.deepStrictEqual(
      checkKyberRoute(data, { tokenIn: USDC, tokenOut: NVDA, amountIn: 100_000_000n, account: ACCOUNT }),
      Result.void
    )
  })

  it("its legs: one through the pool of the two tokens by default", () => {
    const data = kyberRoute(local, {
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      minOut: 1n,
      recipient: ACCOUNT
    })

    const [execution] = decodeFunctionData({ abi: kyberRouterAbi, data }).args
    assert.deepStrictEqual(decodeAbiParameters(LEGS, execution.targetData), [[{
      path: "0x833589fcd6edb6e08f4c7c32d4f71b54bda0291300000ab20000000000000000000078ee7ce2fe4908108c",
      amountIn: 100_000_000n
    }]])
  })
})

describe("zeroExQuote", () => {
  it("a quote TradePolicy reads as 0x's: through the listed Settler, against slippage terms", () => {
    const data = zeroExQuote(local, {
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      minOut: 1n,
      recipient: ACCOUNT
    })

    assert.deepStrictEqual(
      checkZeroExQuote(local, data, { tokenIn: USDC, tokenOut: NVDA, amountIn: 100_000_000n, account: ACCOUNT }),
      Result.void
    )
  })

  it("a split: one action per leg, each its path and input", () => {
    const data = zeroExQuote(local, {
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      minOut: 1n,
      recipient: ACCOUNT,
      legs: [{ path: ["USDC", "NVDA"], amountIn: 60_000_000n }, {
        path: ["USDC", "WETH", "NVDA"],
        amountIn: 40_000_000n
      }]
    })

    const settlement = decodeFunctionData({
      abi: zeroExAbi,
      data: decodeFunctionData({ abi: zeroExAbi, data }).args[4]!
    })
    const [, actions] = settlement.args as unknown as readonly [unknown, ReadonlyArray<`0x${string}`>]
    assert.deepStrictEqual(actions.map((action) => decodeAbiParameters(LEG, action)), [
      [{
        path: "0x833589fcd6edb6e08f4c7c32d4f71b54bda0291300000ab20000000000000000000078ee7ce2fe4908108c",
        amountIn: 60_000_000n
      }],
      [{
        path:
          "0x833589fcd6edb6e08f4c7c32d4f71b54bda029130000324200000000000000000000000000000000000006000032b20000000000000000000078ee7ce2fe4908108c",
        amountIn: 40_000_000n
      }]
    ])
  })
})
