import { baseDeployment } from "@bluechip/chain/deployments/Base"
import { poolRoutes, shapeOf } from "@bluechip/chain/market/Candidates"
import { assert, describe, it } from "@effect/vitest"

describe("poolRoutes", () => {
  it.each(
    [
      {
        name: "a buy of NVDA: its pool, and through WETH",
        tokenIn: "USDC",
        tokenOut: "NVDA",
        venues: ["single", "paths"],
        expected: [["USDC", "NVDA"], ["USDC", "WETH", "NVDA"]]
      },
      {
        name: "a sale of MSTR: its pool, and through cbBTC",
        tokenIn: "MSTR",
        tokenOut: "USDC",
        venues: ["single", "paths"],
        expected: [["MSTR", "USDC"], ["MSTR", "cbBTC", "USDC"]]
      },
      {
        name: "a buy of AAPL, which only trades against USDC",
        tokenIn: "USDC",
        tokenOut: "AAPL",
        venues: ["single", "paths"],
        expected: [["USDC", "AAPL"]]
      },
      {
        name: "a switch from NVDA to MSTR: no pool of the two, paths through USDC and the hops",
        tokenIn: "NVDA",
        tokenOut: "MSTR",
        venues: ["single", "paths"],
        expected: [["NVDA", "USDC", "MSTR"], ["NVDA", "USDC", "cbBTC", "MSTR"], ["NVDA", "WETH", "USDC", "MSTR"]]
      },
      {
        name: "an agent allowed the single pool only",
        tokenIn: "USDC",
        tokenOut: "NVDA",
        venues: ["single"],
        expected: [["USDC", "NVDA"]]
      },
      {
        name: "an agent allowed paths only",
        tokenIn: "USDC",
        tokenOut: "NVDA",
        venues: ["paths"],
        expected: [["USDC", "WETH", "NVDA"]]
      },
      { name: "aggregators only", tokenIn: "USDC", tokenOut: "NVDA", venues: ["kyber", "zeroEx"], expected: [] }
    ] as const
  )("$name", ({ expected, tokenIn, tokenOut, venues }) => {
    assert.deepStrictEqual<ReadonlyArray<ReadonlyArray<string>>>(
      poolRoutes(baseDeployment, tokenIn, tokenOut, venues).map((route) => route.path),
      expected
    )
  })
})

describe("shapeOf", () => {
  it.each(
    [
      { name: "one pool", leg: { venue: "single", path: ["USDC", "NVDA"] }, expected: "single" },
      { name: "a buy through cbBTC", leg: { venue: "paths", path: ["USDC", "cbBTC", "MSTR"] }, expected: "path" },
      { name: "a switch through USDC", leg: { venue: "paths", path: ["NVDA", "USDC", "MSTR"] }, expected: "switch" },
      {
        name: "a switch of three hops",
        leg: { venue: "paths", path: ["NVDA", "WETH", "USDC", "MSTR"] },
        expected: "path"
      },
      { name: "Kyber", leg: { venue: "kyber", path: ["USDC", "NVDA"] }, expected: "kyber" },
      { name: "0x", leg: { venue: "zeroEx", path: ["USDC", "NVDA"] }, expected: "zeroEx" }
    ] as const
  )("$name", ({ expected, leg }) => {
    assert.strictEqual(shapeOf(leg), expected)
  })
})
