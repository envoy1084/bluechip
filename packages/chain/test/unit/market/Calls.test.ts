import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { swapRouterAbi } from "@bluechip/chain/market/Aerodrome"
import { encodePath, feeCall, routeCalls } from "@bluechip/chain/market/Calls"
import { Route, RouteLeg } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { type Address, decodeFunctionData, erc20Abi } from "viem"
import { wideDeployment } from "../../fixtures/Deployments.ts"

const base = deploymentOf("base")
const ACCOUNT: Address = "0x00000000000000000000000000000000b1C0FfEE"
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const NVDA: Address = "0xb20000000000000000000078ee7ce2fE4908108C"
const ROUTER: Address = "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418"
const KYBER: Address = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5"

describe("feeCall", () => {
  it("Base: a transfer of USDC to the fee's recipient, in 6 decimals", () => {
    const call = feeCall(base, 1_500_000n)

    assert.deepStrictEqual(
      { to: call.to, ...decodeFunctionData({ abi: erc20Abi, data: call.data }) },
      { to: USDC, functionName: "transfer", args: ["0x000000000000000000000000000000000000FEE0", 1_500_000n] }
    )
  })

  it("18-decimal cash: the amount in the token's own units", () => {
    const call = feeCall(wideDeployment, 1_500_000n)

    assert.deepStrictEqual(decodeFunctionData({ abi: erc20Abi, data: call.data }).args[1], 15n * 10n ** 17n)
  })
})

describe("encodePath", () => {
  it.each(
    [
      {
        path: ["USDC", "NVDA"],
        expected: "0x833589fcd6edb6e08f4c7c32d4f71b54bda0291300000ab20000000000000000000078ee7ce2fe4908108c"
      },
      {
        path: ["USDC", "cbBTC", "MSTR"],
        expected: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913000032cbb7c0000ab88b473b1f5afd9ef808440eed33bf" +
          "00000ab2000000000000000000004884b426556b92883d"
      },
      {
        path: ["NVDA", "WETH", "USDC", "cbBTC"],
        expected: "0xb20000000000000000000078ee7ce2fe4908108c0000324200000000000000000000000000000000000006" +
          "000032833589fcd6edb6e08f4c7c32d4f71b54bda02913000032cbb7c0000ab88b473b1f5afd9ef808440eed33bf"
      }
    ] as const
  )("$path", ({ expected, path }) => {
    assert.strictEqual(encodePath(base, path).toLowerCase(), expected)
  })

  it.each(
    [
      { name: "one token", path: ["USDC"], message: "a path has one to three hops" },
      { name: "four hops", path: ["USDC", "WETH", "NVDA", "WETH", "USDC"], message: "a path has one to three hops" },
      { name: "a pool Base doesn't list", path: ["USDC", "WETH", "MSTR"], message: "no pool of WETH and MSTR" }
    ] as const
  )("throws on $name", ({ message, path }) => {
    assert.throws(() => encodePath(base, path), message)
  })
})

describe("routeCalls", () => {
  it("a route split across MetaDEX and Kyber: an approval and a swap each, each leg its share of minOut", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 300_000_000n,
      legs: [
        new RouteLeg({ venue: "single", path: ["USDC", "NVDA"], amountIn: 200_000_000n, quotedOut: 1_000_001n }),
        new RouteLeg({ venue: "kyber", path: ["USDC", "NVDA"], amountIn: 100_000_000n, quotedOut: 500_000n })
      ],
      quotedOut: 1_500_001n,
      minOut: 1_485_000n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    const calls = routeCalls(base, route, { recipient: ACCOUNT, built: [null, "0xe21fd0e9"] })

    assert.deepStrictEqual(calls.map((call) => call.to), [USDC, ROUTER, USDC, KYBER])
    assert.deepStrictEqual(decodeFunctionData({ abi: erc20Abi, data: calls[0]!.data }).args, [ROUTER, 200_000_000n])
    assert.deepStrictEqual(decodeFunctionData({ abi: swapRouterAbi, data: calls[1]!.data }).args, [{
      tokenIn: USDC,
      tokenOut: NVDA,
      tickSpacing: 10,
      recipient: ACCOUNT,
      deadline: 1_796_137_200n,
      amountIn: 200_000_000n,
      // 1,485,000 × 1,000,001 / 1,500,001, rounded up.
      amountOutMinimum: 990_001n,
      sqrtPriceLimitX96: 0n
    }])
    assert.deepStrictEqual(decodeFunctionData({ abi: erc20Abi, data: calls[2]!.data }).args, [KYBER, 100_000_000n])
    assert.strictEqual(calls[3]!.data, "0xe21fd0e9")
  })

  it("an owner's aggregator leg: the swap followed by an approval of 0 to the same spender", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      legs: [new RouteLeg({ venue: "kyber", path: ["USDC", "NVDA"], amountIn: 100_000_000n, quotedOut: 500_000n })],
      quotedOut: 500_000n,
      minOut: 495_000n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    const calls = routeCalls(base, route, { recipient: ACCOUNT, built: ["0xe21fd0e9"], revokeAllowances: true })

    assert.deepStrictEqual(calls.map((call) => call.to), [USDC, KYBER, USDC])
    assert.deepStrictEqual(decodeFunctionData({ abi: erc20Abi, data: calls[2]!.data }).args, [KYBER, 0n])
  })

  it("an owner's pool leg: no revocation, the router takes exactly what it was allowed", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      legs: [new RouteLeg({ venue: "single", path: ["USDC", "NVDA"], amountIn: 100_000_000n, quotedOut: 500_000n })],
      quotedOut: 500_000n,
      minOut: 495_000n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    const calls = routeCalls(base, route, { recipient: ACCOUNT, revokeAllowances: true })

    assert.deepStrictEqual(calls.map((call) => call.to), [USDC, ROUTER])
  })

  it("a path leg: MetaDEX's exactInput along it", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "MSTR",
      amountIn: 100_000_000n,
      legs: [
        new RouteLeg({ venue: "paths", path: ["USDC", "cbBTC", "MSTR"], amountIn: 100_000_000n, quotedOut: 700n })
      ],
      quotedOut: 700n,
      minOut: 693n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    const [, swap] = routeCalls(base, route, { recipient: ACCOUNT })

    assert.deepStrictEqual(decodeFunctionData({ abi: swapRouterAbi, data: swap!.data }), {
      functionName: "exactInput",
      args: [{
        path:
          "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913000032cbb7c0000ab88b473b1f5afd9ef808440eed33bf00000ab2000000000000000000004884b426556b92883d",
        recipient: ACCOUNT,
        deadline: 1_796_137_200n,
        amountIn: 100_000_000n,
        amountOutMinimum: 693n
      }]
    })
  })

  it("on 18-decimal USDC and shares: the input scaled down, the minimum out scaled up", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      legs: [
        new RouteLeg({ venue: "single", path: ["USDC", "NVDA"], amountIn: 100_000_000n, quotedOut: 50_000_001n })
      ],
      quotedOut: 50_000_001n,
      minOut: 49_500_001n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    const [approval, swap] = routeCalls(wideDeployment, route, { recipient: ACCOUNT })

    assert.deepStrictEqual(decodeFunctionData({ abi: erc20Abi, data: approval!.data }).args, [
      ROUTER,
      100_000_000n * 10n ** 12n
    ])
    const { amountIn, amountOutMinimum } = decodeFunctionData({ abi: swapRouterAbi, data: swap!.data }).args[0] as {
      readonly amountIn: bigint
      readonly amountOutMinimum: bigint
    }
    assert.deepStrictEqual({ amountIn, amountOutMinimum }, {
      amountIn: 100_000_000n * 10n ** 12n,
      amountOutMinimum: 49_500_001n * 10n ** 10n
    })
  })

  it("throws on an aggregator leg without its built route", () => {
    const route = new Route({
      tokenIn: "USDC",
      tokenOut: "NVDA",
      amountIn: 100_000_000n,
      legs: [new RouteLeg({ venue: "zeroEx", path: ["USDC", "NVDA"], amountIn: 100_000_000n, quotedOut: 500_000n })],
      quotedOut: 500_000n,
      minOut: 495_000n,
      deadline: DateTime.makeUnsafe("2026-12-01T15:00:00Z")
    })

    assert.throws(() => routeCalls(base, route, { recipient: ACCOUNT }), "leg 0 has no built zeroEx route")
  })
})
