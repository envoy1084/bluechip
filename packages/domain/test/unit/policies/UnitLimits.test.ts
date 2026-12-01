import { Shares } from "@bluechip/domain/market/Units"
import type { ShareLimit } from "@bluechip/domain/policies/UnitLimits"
import { unitLimits } from "@bluechip/domain/policies/UnitLimits"
import { assert, describe, it } from "@effect/vitest"

const policies = [{ id: "trade", config: { stocks: ["NVDA", "TSLA"], held: [], direction: "both" } }]
const limit = (symbol: "NVDA" | "TSLA", perOperation: bigint, perDay: bigint): ShareLimit => ({
  symbol,
  perOperation: Shares.make(perOperation),
  perDay: Shares.make(perDay)
})

describe("unitLimits.validate", () => {
  it("accepts a limit per stock it trades", () => {
    assert.deepStrictEqual(unitLimits.validate({ limits: [limit("NVDA", 100_000_000n, 500_000_000n)] }, policies), [])
  })

  it.each(
    [
      {
        name: "a stock twice",
        limits: [limit("NVDA", 1n, 2n), limit("NVDA", 1n, 2n)],
        message: "Each stock can have one limit."
      },
      {
        name: "a limit of 0 shares",
        limits: [limit("NVDA", 0n, 2n)],
        message: "A limit has to be more than 0 shares."
      },
      {
        name: "more at once than a day",
        limits: [limit("NVDA", 3n, 2n)],
        message: "The most at once can't be more than the most a day."
      }
    ]
  )("refuses $name", ({ limits, message }) => {
    assert.deepStrictEqual(unitLimits.validate({ limits }, policies), [{ field: "limits", message }])
  })

  it("refuses a limit for a stock it doesn't trade", () => {
    const problems = unitLimits.validate({ limits: [limit("NVDA", 1n, 2n)] }, [
      { id: "trade", config: { stocks: ["TSLA"], held: [], direction: "both" } }
    ])

    assert.deepStrictEqual(problems, [{ field: "limits", message: "Limits can only be set for the stocks it trades." }])
  })
})

describe("unitLimits.compare", () => {
  it.each(
    [
      {
        name: "a lower daily limit",
        before: [limit("NVDA", 1n, 5n)],
        after: [limit("NVDA", 1n, 4n)],
        expected: "tighter"
      },
      {
        name: "a higher limit at once",
        before: [limit("NVDA", 1n, 5n)],
        after: [limit("NVDA", 2n, 5n)],
        expected: "looser"
      },
      { name: "a stock's limit removed", before: [limit("NVDA", 1n, 5n)], after: [], expected: "looser" },
      { name: "a stock's limit added", before: [], after: [limit("NVDA", 1n, 5n)], expected: "tighter" }
    ]
  )("$name", ({ after, before, expected }) => {
    assert.strictEqual(unitLimits.compare({ limits: before }, { limits: after }), expected)
  })
})

describe("unitLimits.describe", () => {
  it("says each stock's limits in shares", () => {
    const described = unitLimits.describe(
      { limits: [limit("TSLA", 10n * 100_000_000n, 50n * 100_000_000n)] },
      { policies: [], name: (symbol) => symbol }
    )

    assert.deepStrictEqual(described, {
      can: [],
      never: ["Move more than 10 shares of TSLA at once, or 50 shares a day"]
    })
  })
})
