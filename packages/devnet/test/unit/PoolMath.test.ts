import { rangeAround, sqrt, sqrtPriceX96Of, tickOf, unitsWorth } from "@bluechip/devnet/PoolMath"
import { assert, describe, it } from "@effect/vitest"

describe("sqrt", () => {
  it.each([
    { value: 0n, expected: 0n },
    { value: 1n, expected: 1n },
    { value: 15n, expected: 3n },
    { value: 16n, expected: 4n },
    { value: 2n ** 192n, expected: 2n ** 96n }
  ])("$value", ({ expected, value }) => {
    assert.strictEqual(sqrt(value), expected)
  })
})

describe("sqrtPriceX96Of", () => {
  it.each([
    {
      name: "USDC and a $150 stock: 10^8 / (150 × 10^6) stock units per USDC unit",
      token0: { price: 100_000_000n, decimals: 6 },
      token1: { price: 15_000_000_000n, decimals: 8 },
      expected: 64689523806083061751132589430n
    },
    {
      name: "$3,000 WETH and USDC: 3,000 × 10^6 / 10^18 USDC units per wei",
      token0: { price: 300_000_000_000n, decimals: 18 },
      token1: { price: 100_000_000n, decimals: 6 },
      expected: 4339505179874779489431521n
    },
    {
      name: "a $50 stock and $100,000 cbBTC: 50 / 100,000 cbBTC units per stock unit",
      token0: { price: 5_000_000_000n, decimals: 8 },
      token1: { price: 10_000_000_000_000n, decimals: 8 },
      expected: 1771595571142957102961017161n
    }
  ])("$name", ({ expected, token0, token1 }) => {
    assert.strictEqual(sqrtPriceX96Of(token0, token1), expected)
  })
})

describe("tickOf", () => {
  it.each([
    { name: "a price of 1", sqrtPriceX96: 2n ** 96n, expected: 0 },
    { name: "halfway into tick 2", sqrtPriceX96: 79238066158369529849575202648n, expected: 2 },
    { name: "halfway into tick -3, rounded down", sqrtPriceX96: 79218260107975403577295364962n, expected: -3 }
  ])("$name", ({ expected, sqrtPriceX96 }) => {
    assert.strictEqual(tickOf(sqrtPriceX96), expected)
  })
})

describe("rangeAround", () => {
  it.each([
    { name: "ends rounded out to the spacing", tick: 105, width: 100, spacing: 10, expected: { lower: 0, upper: 210 } },
    { name: "a negative tick", tick: -1005, width: 100, spacing: 50, expected: { lower: -1150, upper: -900 } },
    { name: "ends already on the spacing", tick: 200, width: 100, spacing: 50, expected: { lower: 100, upper: 300 } }
  ])("$name", ({ expected, spacing, tick, width }) => {
    assert.deepStrictEqual(rangeAround(tick, width, spacing), expected)
  })
})

describe("unitsWorth", () => {
  it.each([
    {
      name: "$100 of $2,500 WETH",
      usdc: 100_000_000n,
      side: { price: 250_000_000_000n, decimals: 18 },
      expected: 40_000_000_000_000_000n
    },
    {
      name: "$100 of a $50 stock",
      usdc: 100_000_000n,
      side: { price: 5_000_000_000n, decimals: 8 },
      expected: 200_000_000n
    },
    { name: "$100 of USDC", usdc: 100_000_000n, side: { price: 100_000_000n, decimals: 6 }, expected: 100_000_000n }
  ])("$name", ({ expected, side, usdc }) => {
    assert.strictEqual(unitsWorth(usdc, side), expected)
  })
})
