import { Usdc } from "@bluechip/domain/market/Units"
import { proposedBudget, slippageBudget, slippageUsed, weeklyVolume } from "@bluechip/domain/policies/SlippageBudget"
import { assert, describe, it } from "@effect/vitest"

const buyer = { id: "trade", config: { stocks: ["NVDA"], direction: "buy", dailyBudget: 250_000_000n } }
const seller = { id: "trade", config: { stocks: ["NVDA"], direction: "sell", dailyBudget: 0n } }
const sizes = { id: "tradeSize", config: { maxPerTrade: 100_000_000n, minPerTrade: 5_000_000n } }

describe("slippageUsed", () => {
  it.each([
    { name: "as written", now: 0, expected: 2_000_000n },
    { name: "half a week later", now: 302_400, expected: 1_000_000n },
    { name: "a second later, its decay rounded up", now: 1, expected: 1_999_997n },
    { name: "a week later", now: 604_800, expected: 0n },
    { name: "before it was written", now: -10, expected: 2_000_000n }
  ])("$name", ({ expected, now }) => {
    assert.strictEqual(slippageUsed({ used: Usdc.make(2_000_000n), updatedAt: 0 }, now), expected)
  })
})

describe("weeklyVolume", () => {
  it("is a buyer's daily budget seven times", () => {
    assert.strictEqual(weeklyVolume([buyer, sizes]), 1_750_000_000n)
  })

  it("is a seller's largest trade seven times", () => {
    assert.strictEqual(weeklyVolume([seller, sizes]), 700_000_000n)
  })
})

describe("proposedBudget", () => {
  it("is 1% of a week of a buyer's budget", () => {
    assert.strictEqual(proposedBudget([buyer, sizes]), 17_500_000n)
  })

  it("rounds down to whole cents", () => {
    const odd = { ...buyer, config: { ...buyer.config, dailyBudget: 1_234_567n } }

    assert.strictEqual(proposedBudget([odd]), 1_000_000n)
  })

  it("is at least $1", () => {
    assert.strictEqual(proposedBudget([]), 1_000_000n)
  })
})

describe("slippageBudget.validate", () => {
  it("accepts a week of the agent's trading", () => {
    assert.deepStrictEqual(slippageBudget.validate({ budgetUsdc: Usdc.make(1_750_000_000n) }, [buyer, sizes]), [])
  })

  it("refuses more than a week of the agent's trading", () => {
    assert.deepStrictEqual(slippageBudget.validate({ budgetUsdc: Usdc.make(1_750_000_001n) }, [buyer, sizes]), [
      { field: "budgetUsdc", message: "At most $1,750, a week of its trading." }
    ])
  })
})

describe("slippageBudget.describe", () => {
  it.each(
    [
      { name: "whole dollars", budgetUsdc: 15_000_000n, expected: "Lose more than $15 to prices in a week" },
      { name: "cents, as proposed", budgetUsdc: 17_500_000n, expected: "Lose more than $17.50 to prices in a week" }
    ] as const
  )("$name", ({ budgetUsdc, expected }) => {
    const described = slippageBudget.describe({ budgetUsdc: Usdc.make(budgetUsdc) }, {
      policies: [],
      name: (symbol) => symbol
    })

    assert.deepStrictEqual(described, { can: [], never: [expected] })
  })
})
