import { configOf } from "@bluechip/domain/policies/Policy"
import { removePolicy, scratchSpec } from "@bluechip/domain/policies/SpecEdits"
import { venues } from "@bluechip/domain/policies/Venues"
import { assert, describe, it } from "@effect/vitest"
import { heldByVenues, isLastVenue, pickVenue, venueNote } from "../../../../../src/features/agents/model/venueRules.ts"

// A new agent: the exchange's pool and paths, and none of the rules an aggregator needs.
const bare = ["fairPrice", "slippageBudget", "tradeSize"].reduce(
  (spec, id) => removePolicy(spec, id as never),
  scratchSpec()
)

describe("pickVenue", () => {
  it("keeps the catalog's order", () => {
    const spec = pickVenue(pickVenue(bare, "single", false), "single", true)

    assert.deepStrictEqual(configOf(spec.policies, venues), { venues: ["single", "paths"] })
  })

  it("drops a venue", () => {
    assert.deepStrictEqual(configOf(pickVenue(bare, "paths", false).policies, venues), { venues: ["single"] })
  })

  it("adds the rules an aggregator needs with it", () => {
    const spec = pickVenue(bare, "kyber", true)

    assert.deepStrictEqual(configOf(spec.policies, venues), { venues: ["single", "paths", "kyber"] })
    assert.deepStrictEqual(
      spec.policies.map((entry) => entry.id).filter((id) => ["fairPrice", "slippageBudget", "tradeSize"].includes(id)),
      ["tradeSize", "fairPrice", "slippageBudget"]
    )
  })

  it("adds no rule for the exchange's own venues", () => {
    assert.deepStrictEqual(pickVenue(pickVenue(bare, "paths", false), "paths", true), bare)
  })
})

describe("venueNote", () => {
  it("says what an aggregator adds", () => {
    assert.strictEqual(venueNote(bare, "kyber"), "Adds fair price, weekly slippage and trade size too.")
  })

  it("says nothing once its rules are there", () => {
    assert.strictEqual(venueNote(pickVenue(bare, "kyber", true), "zeroEx"), undefined)
  })

  it("says the last venue can't go", () => {
    assert.strictEqual(venueNote(pickVenue(bare, "paths", false), "single"), "It needs somewhere to trade.")
  })

  it("says nothing of a picked venue with others", () => {
    assert.strictEqual(venueNote(bare, "single"), undefined)
  })
})

describe("isLastVenue", () => {
  it("is true of the only venue", () => {
    assert.isTrue(isLastVenue(pickVenue(bare, "paths", false), "single"))
  })

  it("is false with another", () => {
    assert.isFalse(isLastVenue(bare, "single"))
  })

  it("is false of one not picked", () => {
    assert.isFalse(isLastVenue(pickVenue(bare, "paths", false), "paths"))
  })
})

describe("heldByVenues", () => {
  it("holds a rule an aggregator needs", () => {
    assert.strictEqual(heldByVenues(pickVenue(bare, "kyber", true), "fairPrice"), "KyberSwap needs it.")
  })

  it("names every aggregator that needs it", () => {
    const spec = pickVenue(pickVenue(bare, "kyber", true), "zeroEx", true)

    assert.strictEqual(heldByVenues(spec, "tradeSize"), "KyberSwap and 0x need it.")
  })

  it("holds nothing without an aggregator", () => {
    assert.strictEqual(heldByVenues(bare, "fairPrice"), undefined)
  })

  it("holds no other rule", () => {
    assert.strictEqual(heldByVenues(pickVenue(bare, "kyber", true), "tradesPerDay"), undefined)
  })
})
