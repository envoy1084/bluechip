import { routeFeePips } from "@bluechip/domain/ledger/Costs"
import { assert, describe, it } from "@effect/vitest"

describe("routeFeePips", () => {
  it.each(
    [
      {
        name: "the stock's own 0.05% pool",
        legs: [{ amountIn: 100_000_000n, hopFeesPips: [500] }],
        expected: 500
      },
      {
        name: "a path through two 0.3% pools: compounded, not added",
        legs: [{ amountIn: 100_000_000n, hopFeesPips: [3_000, 3_000] }],
        expected: 5_991
      },
      {
        name: "a split: each leg weighted by what it takes in",
        legs: [
          { amountIn: 70_000_000n, hopFeesPips: [500] },
          { amountIn: 30_000_000n, hopFeesPips: [3_000, 3_000] }
        ],
        expected: 2_147
      },
      {
        name: "an aggregator's leg: no fee known, none counted",
        legs: [{ amountIn: 100_000_000n, hopFeesPips: null }],
        expected: 0
      },
      {
        name: "half through an aggregator: half the pool's fee",
        legs: [
          { amountIn: 50_000_000n, hopFeesPips: [500] },
          { amountIn: 50_000_000n, hopFeesPips: null }
        ],
        expected: 250
      },
      {
        name: "no legs",
        legs: [],
        expected: 0
      }
    ] as const
  )("$name", ({ expected, legs }) => {
    assert.strictEqual(routeFeePips(legs), expected)
  })
})
