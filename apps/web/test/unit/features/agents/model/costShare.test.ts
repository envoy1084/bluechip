import { Costs } from "@bluechip/domain/performance/Performance"
import { assert, describe, it } from "@effect/vitest"
import { costShare } from "../../../../../src/features/agents/model/results.ts"

describe("costShare", () => {
  it("pool fees, bluechip's fees and slippage, of what moved", () => {
    const costs = new Costs({ fees: 300_000n, bluechipFees: 600_000n, slippage: 100_000n, gasWei: 0n })

    assert.deepStrictEqual(costShare({ costs, bought: 150_000_000n, sold: 50_000_000n }), {
      dollars: 1_000_000n,
      percent: 0.5
    })
  })

  it("slippage that beat Chainlink takes some back", () => {
    const costs = new Costs({ fees: 300_000n, bluechipFees: 600_000n, slippage: -400_000n, gasWei: 0n })

    assert.strictEqual(costShare({ costs, bought: 100_000_000n, sold: 0n }).dollars, 500_000n)
  })

  it("nothing moved: no share", () => {
    const costs = new Costs({ fees: 0n, bluechipFees: 0n, slippage: 0n, gasWei: 0n })

    assert.deepStrictEqual(costShare({ costs, bought: 0n, sold: 0n }), { dollars: 0n, percent: null })
  })
})
