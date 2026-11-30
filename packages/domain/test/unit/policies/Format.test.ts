import { formatShareCount, listNames } from "@bluechip/domain/policies/Format"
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
      { name: "rounding to one is still plural-free", shares: 1.00001, expected: "1 share" }
    ] as const
  )("$name", ({ expected, shares }) => {
    assert.strictEqual(formatShareCount(shares), expected)
  })
})

describe("listNames", () => {
  it.each(
    [
      { name: "none", names: [], expected: "no stocks" },
      { name: "one", names: ["NVDA"], expected: "NVDA" },
      { name: "two", names: ["NVDA", "AAPL"], expected: "NVDA and AAPL" },
      { name: "three", names: ["NVDA", "AAPL", "TSLA"], expected: "NVDA, AAPL and TSLA" },
      { name: "four, every one named", names: ["NVDA", "AAPL", "TSLA", "META"], expected: "NVDA, AAPL, TSLA and META" },
      {
        name: "five, three and a count",
        names: ["NVDA", "AAPL", "TSLA", "META", "MSFT"],
        expected: "NVDA, AAPL, TSLA and 2 more"
      }
    ] as const
  )("$name", ({ expected, names }) => {
    assert.strictEqual(listNames(names), expected)
  })
})
