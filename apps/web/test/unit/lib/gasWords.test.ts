import { assert, describe, it } from "@effect/vitest"
import { GAS_MODE_WORDS, PAYER_WORDS } from "../../../src/lib/gasWords.ts"

describe("GAS_MODE_WORDS", () => {
  it("names every gas setting", () => {
    assert.deepStrictEqual(GAS_MODE_WORDS, {
      sponsoredFirst: "Sponsored, then your cash",
      usdcOnly: "Always from your cash",
      sponsoredOnly: "Sponsored only"
    })
  })
})

describe("PAYER_WORDS", () => {
  it("says who paid", () => {
    assert.deepStrictEqual(PAYER_WORDS, {
      sponsored: "paid by bluechip",
      usdc: "paid from your cash",
      account: "paid from your account"
    })
  })
})
