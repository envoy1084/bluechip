import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import { feeAmountText, feeText } from "../../../src/lib/feeWords.ts"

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
