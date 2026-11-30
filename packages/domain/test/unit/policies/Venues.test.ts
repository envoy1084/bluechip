import { venues } from "@bluechip/domain/policies/Venues"
import { assert, describe, it } from "@effect/vitest"

const guarded = [
  { id: "fairPrice", config: {} },
  { id: "slippageBudget", config: {} },
  { id: "tradeSize", config: {} }
]

describe("venues.validate", () => {
  it("accepts MetaDEX alone with no rules", () => {
    assert.deepStrictEqual(venues.validate({ venues: ["single", "paths"] }, []), [])
  })

  it("accepts an aggregator with the three rules that bound it", () => {
    assert.deepStrictEqual(venues.validate({ venues: ["single", "kyber", "zeroEx"] }, guarded), [])
  })

  it.each(["fairPrice", "slippageBudget", "tradeSize"])("refuses an aggregator without %s", (missing) => {
    const problems = venues.validate({ venues: ["kyber"] }, guarded.filter((entry) => entry.id !== missing))

    assert.deepStrictEqual(problems, [
      { field: "venues", message: "An aggregator needs a fair price, a weekly slippage budget and a trade size." }
    ])
  })

  it("refuses no venue", () => {
    assert.deepStrictEqual(venues.validate({ venues: [] }, []), [{
      field: "venues",
      message: "Pick at least one venue."
    }])
  })

  it("refuses a venue picked twice", () => {
    assert.deepStrictEqual(venues.validate({ venues: ["single", "single"] }, []), [
      { field: "venues", message: "Each venue can be picked once." }
    ])
  })
})

describe("venues.compare", () => {
  it.each(
    [
      { name: "a venue added", before: ["single"], after: ["single", "kyber"], expected: "looser" },
      { name: "a venue removed", before: ["single", "kyber"], after: ["single"], expected: "tighter" },
      { name: "the same, in another order", before: ["paths", "single"], after: ["single", "paths"], expected: "same" }
    ] as const
  )("$name", ({ after, before, expected }) => {
    assert.strictEqual(venues.compare({ venues: before }, { venues: after }), expected)
  })
})

describe("venues.describe", () => {
  it("names all four venues", () => {
    const described = venues.describe(
      { venues: ["single", "paths", "kyber", "zeroEx"] },
      { policies: [], name: (symbol) => symbol }
    )

    assert.deepStrictEqual(described, {
      can: ["Trade through Aerodrome, Aerodrome through other pools, KyberSwap and 0x"],
      never: ["Trade anywhere else"]
    })
  })
})
