import type { TradeConfig } from "@bluechip/domain/policies/Trade"
import { trade } from "@bluechip/domain/policies/Trade"
import { assert, describe, it } from "@effect/vitest"

const config = (patch: Partial<TradeConfig> = {}): TradeConfig => ({
  ...trade.defaults,
  stocks: ["NVDA"],
  ...patch
})

describe("trade.validate", () => {
  it("accepts a buyer with no rule bounding sales", () => {
    assert.deepStrictEqual(trade.validate(config({ direction: "buy" }), []), [])
  })

  it("refuses an agent that sells with no weekly loss limit", () => {
    assert.deepStrictEqual(trade.validate(config({ direction: "both" }), [{ id: "fairPrice", config: {} }]), [
      { field: "direction", message: "An agent that sells needs a weekly loss limit." }
    ])
  })

  it("accepts an agent that sells with a weekly loss limit", () => {
    assert.deepStrictEqual(trade.validate(config({ direction: "both" }), [{ id: "slippageBudget", config: {} }]), [])
  })

  it("accepts an agent that sells with share limits", () => {
    assert.deepStrictEqual(trade.validate(config({ direction: "both" }), [{ id: "unitLimits", config: {} }]), [])
  })

  it("refuses a stock both traded and held only", () => {
    assert.deepStrictEqual(trade.validate(config({ direction: "buy", held: ["NVDA"] }), []), [
      { field: "held", message: "Each stock can be picked once." }
    ])
  })

  it("refuses an agent that only sells with a daily budget", () => {
    const problems = trade.validate(config({ direction: "sell" }), [{ id: "slippageBudget", config: {} }])

    assert.deepStrictEqual(problems, [{ field: "dailyBudget", message: "An agent that only sells never spends." }])
  })
})

describe("trade.compare", () => {
  it.each(
    [
      { name: "trading while markets are closed allowed", before: false, after: true, expected: "looser" },
      { name: "trading while markets are closed stopped", before: true, after: false, expected: "tighter" }
    ] as const
  )("$name", ({ after, before, expected }) => {
    const change = trade.compare(config({ tradeWhilePaused: before }), config({ tradeWhilePaused: after }))

    assert.strictEqual(change, expected)
  })
})

describe("trade.describe", () => {
  it("says which stocks it only holds and that it waits for markets to open", () => {
    const described = trade.describe(config({ direction: "buy", held: ["AAPL"], tradeWhilePaused: false }), {
      policies: [],
      name: (symbol) => symbol
    })

    assert.deepStrictEqual(described, {
      can: ["Buy NVDA", "Spend up to $250 a day"],
      never: [
        "Send money out of your account",
        "Trade stocks you didn't pick",
        "Trade AAPL",
        "Trade while markets are closed"
      ]
    })
  })
})
