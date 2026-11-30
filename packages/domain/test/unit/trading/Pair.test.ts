import { pairKind } from "@bluechip/domain/trading/Pair"
import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"

describe("pairKind", () => {
  it.each(
    [
      { tokenIn: "USDC", tokenOut: "NVDA", expected: Result.succeed("buy") },
      { tokenIn: "NVDA", tokenOut: "USDC", expected: Result.succeed("sell") },
      { tokenIn: "AAPL", tokenOut: "NVDA", expected: Result.succeed("switch") },
      { tokenIn: "NVDA", tokenOut: "NVDA", expected: Result.fail("A swap needs two different tokens.") },
      { tokenIn: "USDC", tokenOut: "USDC", expected: Result.fail("A swap needs two different tokens.") }
    ] as const
  )("$tokenIn for $tokenOut", ({ expected, tokenIn, tokenOut }) => {
    assert.deepStrictEqual<unknown>(pairKind(tokenIn, tokenOut), expected)
  })
})
