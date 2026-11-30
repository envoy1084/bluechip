import { formatShareCount, formatShares } from "@bluechip/ui/lib/format"
import { assert, describe, it } from "@effect/vitest"

describe("formatShareCount", () => {
  it.each(
    [
      { name: "exactly one", shares: 1, expected: "1 share" },
      { name: "whole shares", shares: 12, expected: "12 shares" },
      { name: "none", shares: 0, expected: "0 shares" },
      { name: "a half", shares: 0.5, expected: "0.5 shares" },
      { name: "a token's 8 decimals, to 4", shares: 12.34567891, expected: "12.3457 shares" },
      { name: "a fraction, to 4 significant digits", shares: 0.00412345, expected: "0.004123 shares" },
      { name: "a fraction under a ten-thousandth", shares: 0.00000123, expected: "0.00000123 shares" },
      { name: "thousands keep their decimals", shares: 1234.56789, expected: "1,234.5679 shares" },
      { name: "a negative count with a true minus", shares: -0.5, expected: "−0.5 shares" },
      { name: "rounding to one is singular", shares: 1.00001, expected: "1 share" }
    ] as const
  )("$name", ({ expected, shares }) => {
    assert.strictEqual(formatShareCount(shares), expected)
  })
})

describe("formatShares", () => {
  it("keeps a token's 8 decimals", () => {
    assert.strictEqual(formatShares(0.12345678), "0.12345678")
  })
})
