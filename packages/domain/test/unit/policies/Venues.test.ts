import { venues } from "@bluechip/domain/policies/Venues"
import { assert, describe, it } from "@effect/vitest"

describe("venues.validate", () => {
  it("accepts Aerodrome alone with no rules", () => {
    assert.deepStrictEqual(venues.validate({ venues: ["pools"] }, []), [])
  })

  it("accepts an aggregator with a weekly loss limit", () => {
    const problems = venues.validate({ venues: ["pools", "kyber", "zeroEx"] }, [{ id: "slippageBudget", config: {} }])

    assert.deepStrictEqual(problems, [])
  })

  it("refuses an aggregator without a weekly loss limit, whatever else bounds it", () => {
    const problems = venues.validate({ venues: ["kyber"] }, [
      { id: "fairPrice", config: {} },
      { id: "tradeSize", config: {} }
    ])

    assert.deepStrictEqual(problems, [
      { field: "venues", message: "The best price across exchanges needs a weekly loss limit." }
    ])
  })

  it("refuses no venue", () => {
    assert.deepStrictEqual(venues.validate({ venues: [] }, []), [{
      field: "venues",
      message: "Pick at least one venue."
    }])
  })

  it("refuses a venue picked twice", () => {
    assert.deepStrictEqual(venues.validate({ venues: ["pools", "pools"] }, []), [
      { field: "venues", message: "Each venue can be picked once." }
    ])
  })
})

describe("venues.compare", () => {
  it.each(
    [
      { name: "a venue added", before: ["pools"], after: ["pools", "kyber"], expected: "looser" },
      { name: "a venue removed", before: ["pools", "kyber"], after: ["pools"], expected: "tighter" },
      { name: "the same, in another order", before: ["kyber", "pools"], after: ["pools", "kyber"], expected: "same" }
    ] as const
  )("$name", ({ after, before, expected }) => {
    assert.strictEqual(venues.compare({ venues: before }, { venues: after }), expected)
  })
})

describe("venues.describe", () => {
  it("names every venue", () => {
    const described = venues.describe({ venues: ["pools", "kyber", "zeroEx"] }, { policies: [], name: (s) => s })

    assert.deepStrictEqual(described, {
      can: ["Trade through Aerodrome, KyberSwap and 0x"],
      never: ["Trade anywhere else"]
    })
  })
})
