import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { feeAmountText, feeLineOf, feeText } from "../../../src/lib/feeWords.ts"

describe("feeAmountText", () => {
  it.each([[150_000n, "$0.15"], [9_999n, "Under $0.01"], [10_000n, "$0.01"], [0n, "$0.00"]] as const)(
    "%s",
    (usdc, expected) => {
      assert.strictEqual(feeAmountText(usdc), expected)
    }
  )
})

describe("feeText", () => {
  it("a $50 buy on Free", () => {
    assert.strictEqual(feeText({ bps: 30, usdc: Usdc.make(149_551n) }), "0.30%, $0.15")
  })
})

describe("feeLineOf", () => {
  it("routed: the route's rate and amount", () => {
    assert.deepStrictEqual(feeLineOf({ bps: 15, usdc: Usdc.make(74_887n) }, 30), {
      state: "ready",
      rate: "0.15%",
      amount: "$0.07"
    })
  })

  it("routing: a shimmer, with the plan's rate", () => {
    assert.deepStrictEqual(feeLineOf("loading", 30), { state: "loading", rate: "0.30%" })
  })

  it("the route couldn't be read: the plan's rate alone", () => {
    assert.deepStrictEqual(feeLineOf("failed", 5), { state: "rate", rate: "0.05%" })
  })

  it("the route couldn't be read, nor the plan: no line", () => {
    assert.strictEqual(feeLineOf("failed", null), null)
  })
})
