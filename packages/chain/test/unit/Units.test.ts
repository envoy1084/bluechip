import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { decimalsOf, fromRaw, scale, toRaw } from "@bluechip/chain/Units"
import { assert, describe, it } from "@effect/vitest"
import { wideDeployment } from "../fixtures/Deployments.ts"

const base = deploymentOf("base")

describe("scale", () => {
  it.each(
    [
      { name: "the same decimals", amount: 1_234_567n, from: 6, to: 6, rounding: "down", expected: 1_234_567n },
      {
        name: "up to more decimals",
        amount: 1_500_000n,
        from: 6,
        to: 18,
        rounding: "down",
        expected: 1_500_000n * 10n ** 12n
      },
      {
        name: "up to more decimals, rounding up",
        amount: 7n,
        from: 8,
        to: 18,
        rounding: "up",
        expected: 7n * 10n ** 10n
      },
      { name: "down, exact", amount: 2n * 10n ** 18n, from: 18, to: 6, rounding: "down", expected: 2_000_000n },
      {
        name: "down, exact, rounding up",
        amount: 2n * 10n ** 18n,
        from: 18,
        to: 6,
        rounding: "up",
        expected: 2_000_000n
      },
      {
        name: "down, a remainder rounded down",
        amount: 10n ** 18n + 1n,
        from: 18,
        to: 6,
        rounding: "down",
        expected: 1_000_000n
      },
      {
        name: "down, a remainder rounded up",
        amount: 10n ** 18n + 1n,
        from: 18,
        to: 6,
        rounding: "up",
        expected: 1_000_001n
      },
      { name: "down, under one unit, rounded down", amount: 999n, from: 18, to: 6, rounding: "down", expected: 0n },
      { name: "down, under one unit, rounded up", amount: 999n, from: 18, to: 6, rounding: "up", expected: 1n },
      { name: "zero, rounded up", amount: 0n, from: 18, to: 6, rounding: "up", expected: 0n }
    ] as const
  )("$name", ({ amount, expected, from, rounding, to }) => {
    assert.strictEqual(scale(amount, from, to, rounding), expected)
  })
})

describe("decimalsOf", () => {
  it.each(
    [
      { token: "USDC", expected: 6 },
      { token: "NVDA", expected: 8 },
      { token: "WETH", expected: 18 },
      { token: "cbBTC", expected: 8 }
    ] as const
  )("Base's $token: $expected", ({ expected, token }) => {
    assert.strictEqual(decimalsOf(base, token), expected)
  })

  it("an 18-decimal chain's USDC and stocks", () => {
    assert.deepStrictEqual([decimalsOf(wideDeployment, "USDC"), decimalsOf(wideDeployment, "TSLA")], [18, 18])
  })

  it("throws on a stock the deployment doesn't list", () => {
    assert.throws(() => decimalsOf(base, "XYZ" as never), "no stock XYZ on base")
  })
})

describe("toRaw", () => {
  it.each(
    [
      { name: "Base's USDC, as it is", token: "USDC", amount: 12_345_678n, expected: 12_345_678n },
      { name: "Base's shares, as they are", token: "NVDA", amount: 150_000_000n, expected: 150_000_000n },
      { name: "WETH, the chain's own", token: "WETH", amount: 10n ** 18n, expected: 10n ** 18n }
    ] as const
  )("$name", ({ amount, expected, token }) => {
    assert.strictEqual(toRaw(base, token, amount, "down"), expected)
  })

  it("18-decimal USDC: $12.345678", () => {
    assert.strictEqual(toRaw(wideDeployment, "USDC", 12_345_678n, "down"), 12_345_678n * 10n ** 12n)
  })

  it("18-decimal shares: 1.5 shares", () => {
    assert.strictEqual(toRaw(wideDeployment, "NVDA", 150_000_000n, "down"), 1_500_000_000_000_000_000n)
  })
})

describe("fromRaw", () => {
  it("18-decimal USDC with dust, rounded down: a balance", () => {
    assert.strictEqual(fromRaw(wideDeployment, "USDC", 12_345_678_999_999_999_999n, "down"), 12_345_678n)
  })

  it("18-decimal USDC with dust, rounded up: what counts against a limit", () => {
    assert.strictEqual(fromRaw(wideDeployment, "USDC", 12_345_678_000_000_000_001n, "up"), 12_345_679n)
  })

  it("18-decimal shares with dust, rounded down", () => {
    assert.strictEqual(fromRaw(wideDeployment, "NVDA", 1_500_000_009_999_999_999n, "down"), 150_000_000n)
  })

  it.each(
    [
      { token: "USDC", amount: 987_654_321n },
      { token: "NVDA", amount: 123_456_789n }
    ] as const
  )("18-decimal $token round-trips the app's amount", ({ amount, token }) => {
    assert.strictEqual(fromRaw(wideDeployment, token, toRaw(wideDeployment, token, amount, "down"), "down"), amount)
  })
})
