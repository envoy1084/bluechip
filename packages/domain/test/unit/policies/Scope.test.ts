import { scopeOf } from "@bluechip/domain/policies/Scope"
import { assert, describe, it } from "@effect/vitest"

describe("scopeOf", () => {
  it.each([
    { rule: "stockCap", expected: "portfolio" },
    { rule: "cashReserve", expected: "portfolio" },
    { rule: "rebalance", expected: "portfolio" },
    { rule: "tradeSize", expected: "traded" },
    { rule: "fairPrice", expected: "traded" },
    { rule: "slippageBudget", expected: "traded" },
    { rule: "stopLossFloor", expected: "traded" }
  ])("$rule: $expected", ({ expected, rule }) => {
    assert.strictEqual(scopeOf([{ id: "trade", config: null }, { id: rule, config: null }]), expected)
  })

  it("is traded for no rules", () => {
    assert.strictEqual(scopeOf([]), "traded")
  })
})
