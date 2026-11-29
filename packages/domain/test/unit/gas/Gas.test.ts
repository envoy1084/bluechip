import { payerFor } from "@bluechip/domain/gas/Gas"
import { assert, describe, it } from "@effect/vitest"

describe("payerFor", () => {
  it.each(
    [
      {
        name: "safety with nothing left",
        kind: "safety",
        mode: "usdcOnly",
        left: false,
        usdc: false,
        expected: "sponsored"
      },
      { name: "an owner operation", kind: "owner", mode: "usdcOnly", left: false, usdc: true, expected: "sponsored" },
      {
        name: "a trade while the budget lasts",
        kind: "trade",
        mode: "sponsoredFirst",
        left: true,
        usdc: true,
        expected: "sponsored"
      },
      {
        name: "a trade after the budget",
        kind: "trade",
        mode: "sponsoredFirst",
        left: false,
        usdc: true,
        expected: "usdc"
      },
      {
        name: "a trade after the budget, no USDC",
        kind: "trade",
        mode: "sponsoredFirst",
        left: false,
        usdc: false,
        expected: "wait"
      },
      { name: "a trade, USDC only", kind: "trade", mode: "usdcOnly", left: true, usdc: true, expected: "usdc" },
      {
        name: "a trade, USDC only, not allowed",
        kind: "trade",
        mode: "usdcOnly",
        left: true,
        usdc: false,
        expected: "wait"
      },
      {
        name: "a trade, sponsored only, budget left",
        kind: "trade",
        mode: "sponsoredOnly",
        left: true,
        usdc: true,
        expected: "sponsored"
      },
      {
        name: "a trade, sponsored only, budget spent",
        kind: "trade",
        mode: "sponsoredOnly",
        left: false,
        usdc: true,
        expected: "wait"
      }
    ] as const
  )("$name: $expected", ({ expected, kind, left, mode, usdc }) => {
    assert.strictEqual(payerFor(kind, mode, { sponsoredLeft: left, usdcAllowed: usdc }), expected)
  })
})
