import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { checkKyberRoute, checkZeroExQuote } from "@bluechip/chain/market/Aggregators"
import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"
import type { Address, Hex } from "viem"
import kyberBuy from "../../../../../contracts/test/fixtures/calldata/kyber-buy-aapl.json" with { type: "json" }
import kyberSell from "../../../../../contracts/test/fixtures/calldata/kyber-sell-aapl.json" with { type: "json" }
import zeroExUnchecked from "../../../../../contracts/test/fixtures/calldata/zerox-buy-aapl-unchecked.json" with {
  type: "json"
}
import zeroExBuy from "../../../../../contracts/test/fixtures/calldata/zerox-buy-aapl.json" with { type: "json" }

// Routes the aggregators' APIs built on Base (`contracts/test/fixtures/calldata/`).
const base = deploymentOf("base")
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const AAPL: Address = "0xb200000000000000000000C2e324d24d7eEcd1fb"
const DEAD: Address = "0x000000000000000000000000000000000000dEaD"
const TAKER: Address = "0x00000000000000000000000000000000b1C0FfEE"

describe("checkKyberRoute", () => {
  it.each(
    [
      {
        name: "a buy for the account",
        data: kyberBuy.data,
        expected: { tokenIn: USDC, tokenOut: AAPL, amountIn: 100_000_000n, account: DEAD },
        result: Result.void
      },
      {
        name: "a sell for the account",
        data: kyberSell.data,
        expected: { tokenIn: AAPL, tokenOut: USDC, amountIn: 100_000_000n, account: DEAD },
        result: Result.void
      },
      {
        name: "a route for another amount",
        data: kyberBuy.data,
        expected: { tokenIn: USDC, tokenOut: AAPL, amountIn: 200_000_000n, account: DEAD },
        result: Result.fail("notAllowed")
      },
      {
        name: "a route paying another account",
        data: kyberBuy.data,
        expected: { tokenIn: USDC, tokenOut: AAPL, amountIn: 100_000_000n, account: TAKER },
        result: Result.fail("notAllowed")
      },
      {
        name: "calldata that isn't Kyber's swap",
        data: zeroExBuy.data,
        expected: { tokenIn: USDC, tokenOut: AAPL, amountIn: 100_000_000n, account: TAKER },
        result: Result.fail("notAllowed")
      }
    ] as const
  )("$name", ({ data, expected, result }) => {
    assert.deepStrictEqual<unknown>(checkKyberRoute(data as Hex, expected), result)
  })
})

describe("checkZeroExQuote", () => {
  it.each(
    [
      {
        name: "a quote settled against its slippage terms",
        deployment: base,
        data: zeroExBuy.data,
        account: TAKER,
        result: Result.void
      },
      {
        name: "a quote whose actions pay the taker directly",
        deployment: base,
        data: zeroExUnchecked.data,
        account: TAKER,
        result: Result.fail("noSlippageTerms")
      },
      {
        name: "a quote through a Settler the deployment doesn't list",
        deployment: {
          ...base,
          aggregators: {
            ...base.aggregators,
            zeroEx: { ...base.aggregators.zeroEx!, settler: "0x0000000000000000000000000000000000005e77" }
          }
        },
        data: zeroExBuy.data,
        account: TAKER,
        result: Result.fail("otherSettler")
      },
      {
        name: "a quote paying another account",
        deployment: base,
        data: zeroExBuy.data,
        account: DEAD,
        result: Result.fail("notAllowed")
      },
      {
        name: "a network without 0x",
        deployment: { ...base, aggregators: { ...base.aggregators, zeroEx: null } },
        data: zeroExBuy.data,
        account: TAKER,
        result: Result.fail("notAllowed")
      }
    ] as const
  )("$name", ({ account, data, deployment, result }) => {
    const expected = { tokenIn: USDC, tokenOut: AAPL, amountIn: 100_000_000n, account }

    assert.deepStrictEqual<unknown>(checkZeroExQuote(deployment, data as Hex, expected), result)
  })
})
