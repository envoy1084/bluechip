import { assert, describe, it } from "@effect/vitest"
import { VENUE_WORDS, venueList } from "../../../src/lib/venueWords.ts"

describe("VENUE_WORDS", () => {
  it("says every venue, and which need the rules that bound a route", () => {
    assert.deepStrictEqual(VENUE_WORDS, {
      single: {
        name: "Aerodrome pool",
        line: "Straight from cash to the stock, in the exchange's own pool.",
        needsRules: false
      },
      paths: {
        name: "Aerodrome path",
        line: "Through another token on the same exchange, such as WETH, when that brings more.",
        needsRules: false
      },
      kyber: {
        name: "KyberSwap",
        line: "An aggregator that looks across exchanges for the best price.",
        needsRules: true
      },
      zeroEx: { name: "0x", line: "An aggregator that looks across exchanges for the best price.", needsRules: true }
    })
  })
})

describe("venueList", () => {
  it.each(
    [
      { name: "none", venues: [], expected: "Nowhere" },
      { name: "one", venues: ["single"], expected: "Aerodrome pool" },
      { name: "two", venues: ["single", "paths"], expected: "Aerodrome pool and Aerodrome path" },
      {
        name: "every venue",
        venues: ["single", "paths", "kyber", "zeroEx"],
        expected: "Aerodrome pool, Aerodrome path, KyberSwap and 0x"
      }
    ] as const
  )("$name", ({ expected, venues }) => {
    assert.strictEqual(venueList(venues), expected)
  })
})
