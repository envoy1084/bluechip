import { Costs } from "@bluechip/domain/performance/Performance"
import { assert, describe, it } from "@effect/vitest"
import { costsSentence } from "../../../src/lib/performance.ts"

describe("costsSentence", () => {
  it.each([
    {
      name: "fees, slippage and gas",
      fees: 70_000n,
      bluechipFees: 0n,
      slippage: 40_000n,
      gasWei: 1_768_000_000_000_000n,
      expected: "$0.07 in pool fees and $0.04 of slippage, plus 0.0018 ETH of gas"
    },
    {
      name: "slippage that beat Chainlink",
      fees: 20_000n,
      bluechipFees: 0n,
      slippage: -10_000n,
      gasWei: 0n,
      expected: "$0.02 in pool fees and $0.01 better than Chainlink, no gas"
    },
    {
      name: "gas under what it shows",
      fees: 20_000n,
      bluechipFees: 0n,
      slippage: 20_000n,
      gasWei: 3_960_000_000_000n,
      expected: "$0.02 in pool fees and $0.02 of slippage, plus under 0.0001 ETH of gas"
    },
    {
      name: "the least gas it shows",
      fees: 0n,
      bluechipFees: 0n,
      slippage: 0n,
      gasWei: 50_000_000_000_000n,
      expected: "$0.00 in pool fees and $0.00 of slippage, plus 0.0001 ETH of gas"
    },
    {
      name: "bluechip's fees beside the pools'",
      fees: 70_000n,
      bluechipFees: 150_000n,
      slippage: 40_000n,
      gasWei: 0n,
      expected: "$0.07 in pool fees, $0.15 in bluechip fees and $0.04 of slippage, no gas"
    }
  ])("$name", ({ bluechipFees, expected, fees, gasWei, slippage }) => {
    assert.strictEqual(costsSentence(new Costs({ fees, bluechipFees, slippage, gasWei })), expected)
  })
})
