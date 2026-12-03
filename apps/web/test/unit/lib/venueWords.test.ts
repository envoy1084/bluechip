import { assert, describe, it } from "@effect/vitest"
import { VENUE_CHOICES, venueChoiceOf, venueList } from "../../../src/lib/venueWords.ts"

describe("VENUE_CHOICES", () => {
  it("Best price: Aerodrome and KyberSwap, with 0x not offered", () => {
    assert.deepStrictEqual(VENUE_CHOICES.bestPrice.venues, ["pools", "kyber"])
  })
})

describe("venueChoiceOf", () => {
  it.each(
    [
      { name: "Aerodrome alone", venues: ["pools"], expected: "aerodrome" },
      { name: "every venue", venues: ["pools", "kyber", "zeroEx"], expected: "bestPrice" },
      { name: "one aggregator", venues: ["pools", "kyber"], expected: "bestPrice" }
    ] as const
  )("$name", ({ expected, venues }) => {
    assert.strictEqual(venueChoiceOf(venues), expected)
  })
})

describe("venueList", () => {
  it.each(
    [
      { name: "none", venues: [], expected: "Nowhere" },
      { name: "one", venues: ["pools"], expected: "Aerodrome" },
      { name: "every venue", venues: ["pools", "kyber", "zeroEx"], expected: "Aerodrome, KyberSwap and 0x" }
    ] as const
  )("$name", ({ expected, venues }) => {
    assert.strictEqual(venueList(venues), expected)
  })
})
