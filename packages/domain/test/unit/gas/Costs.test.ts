import { costWei, maxCostWei, usdOfWei } from "@bluechip/domain/gas/Costs"
import { assert, describe, it } from "@effect/vitest"

describe("maxCostWei", () => {
  it.each(
    [
      {
        name: "sponsored: gas and L1 fee, plus Alchemy's 8%",
        operation: { gasLimits: 1_000_000n, maxFeePerGas: 10_000_000n, l1Fee: 1_000_000_000n, payer: "sponsored" },
        expected: 10_801_080_000_000n
      },
      {
        name: "paid in USDC: no Alchemy fee",
        operation: { gasLimits: 1_000_000n, maxFeePerGas: 10_000_000n, l1Fee: 1_000_000_000n, payer: "usdc" },
        expected: 10_001_000_000_000n
      },
      {
        name: "sponsored, a fee that doesn't divide: rounded up",
        operation: { gasLimits: 1n, maxFeePerGas: 1n, l1Fee: 0n, payer: "sponsored" },
        expected: 2n
      },
      {
        name: "nothing at all",
        operation: { gasLimits: 0n, maxFeePerGas: 0n, l1Fee: 0n, payer: "sponsored" },
        expected: 0n
      }
    ] as const
  )("$name", ({ expected, operation }) => {
    assert.strictEqual(maxCostWei(operation), expected)
  })
})

describe("costWei", () => {
  it.each(
    [
      {
        name: "sponsored, a quarter of the bundle's calldata",
        included: {
          payer: "sponsored",
          actualGasUsed: 277_249n,
          actualGasCost: 0n,
          effectiveGasPrice: 6_000_000n,
          l1Fee: 4_000_000_000n,
          operationBytes: 1_000,
          bundleBytes: 4_000
        },
        expected: 1_797_653_520_000n
      },
      {
        name: "sponsored, alone in its bundle: all its L1 fee",
        included: {
          payer: "sponsored",
          actualGasUsed: 100_000n,
          actualGasCost: 0n,
          effectiveGasPrice: 1_000_000n,
          l1Fee: 1_000_000_000n,
          operationBytes: 500,
          bundleBytes: 500
        },
        expected: 109_080_000_000n
      },
      {
        name: "sponsored, a bundle without calldata: no L1 share",
        included: {
          payer: "sponsored",
          actualGasUsed: 100_000n,
          actualGasCost: 0n,
          effectiveGasPrice: 1_000_000n,
          l1Fee: 1_000_000_000n,
          operationBytes: 0,
          bundleBytes: 0
        },
        expected: 108_000_000_000n
      },
      {
        name: "paid in USDC: what the account paid",
        included: {
          payer: "usdc",
          actualGasUsed: 277_249n,
          actualGasCost: 2_000_000_000_000n,
          effectiveGasPrice: 6_000_000n,
          l1Fee: 4_000_000_000n,
          operationBytes: 1_000,
          bundleBytes: 4_000
        },
        expected: 2_000_000_000_000n
      }
    ] as const
  )("$name", ({ expected, included }) => {
    assert.strictEqual(costWei(included), expected)
  })
})

describe("usdOfWei", () => {
  it.each([
    { name: "0.001 ETH at $3,000", wei: 1_000_000_000_000_000n, ethUsd: 300_000_000_000n, expected: 3 },
    {
      name: "a trade's gas, to a hundredth of a cent",
      wei: 1_797_653_520_000n,
      ethUsd: 300_000_000_000n,
      expected: 0.0053
    },
    { name: "no ETH price", wei: 1_000_000_000_000_000n, ethUsd: 0n, expected: 0 }
  ])("$name", ({ ethUsd, expected, wei }) => {
    assert.strictEqual(usdOfWei(wei, ethUsd), expected)
  })
})
