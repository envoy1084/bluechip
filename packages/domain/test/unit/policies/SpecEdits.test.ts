import { checkSpec } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import {
  addPolicy,
  cantRemove,
  hasPolicy,
  scratchSpec,
  setDirection,
  setVenues
} from "@bluechip/domain/policies/SpecEdits"
import { draftSpec } from "@bluechip/domain/policies/Templates"
import { trade } from "@bluechip/domain/policies/Trade"
import { assert, describe, it } from "@effect/vitest"

// A Weekly buyer moved to Aerodrome only: the one agent that needs no weekly loss limit.
const buyer = setVenues(draftSpec({ template: "weeklyBuyer", preset: "balanced", stocks: ["NVDA"], targets: [] }), [
  "pools"
])
const withoutLossLimit = setVenues(
  { ...buyer, policies: buyer.policies.filter((entry) => entry.id !== "slippageBudget") } as typeof buyer,
  ["pools"]
)

describe("setDirection", () => {
  it("gives an agent that starts selling a weekly loss limit", () => {
    assert.isTrue(hasPolicy(setDirection(withoutLossLimit, "both"), "slippageBudget"))
  })

  it("gives an agent that only buys none", () => {
    assert.isFalse(hasPolicy(setDirection(withoutLossLimit, "buy"), "slippageBudget"))
  })
})

describe("setVenues", () => {
  it("gives the best price across exchanges a weekly loss limit", () => {
    assert.isTrue(hasPolicy(setVenues(withoutLossLimit, ["pools", "kyber"]), "slippageBudget"))
  })
})

describe("addPolicy", () => {
  it("makes an agent with a target mix buy and sell", () => {
    const spec = addPolicy(setDirection(buyer, "buy"), "rebalance")

    assert.strictEqual(configOf(spec.policies, trade)?.direction, "both")
  })
})

describe("cantRemove", () => {
  it("keeps the weekly loss limit of an agent that sells", () => {
    assert.strictEqual(cantRemove(setDirection(buyer, "both"), "slippageBudget"), "An agent that sells needs it.")
  })

  it("keeps the weekly loss limit of an agent on the best price", () => {
    assert.strictEqual(cantRemove(setVenues(buyer, ["pools", "zeroEx"]), "slippageBudget"), "The best price needs it.")
  })

  it("lets a buyer on Aerodrome drop it", () => {
    assert.isUndefined(cantRemove(buyer, "slippageBudget"))
  })
})

describe("scratchSpec", () => {
  it("can be locked once it has a stock", () => {
    const spec = scratchSpec()
    const picked = {
      ...spec,
      policies: spec.policies.map((entry) =>
        entry.id === "trade" ? { id: "trade", config: { ...entry.config, stocks: ["NVDA"] } } : entry
      )
    } as typeof spec

    assert.deepStrictEqual(checkSpec(picked), [])
  })
})
