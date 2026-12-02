import { costUsd, maxCostWei, operationCost, usdOfWei } from "@bluechip/domain/gas/Costs"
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

describe("operationCost", () => {
  // 300,000 gas of a bundle of 600,000 at 0.006 gwei, a quarter of its 4 gwei L1 fee by calldata.
  const included = {
    actualGasUsed: 300_000n,
    actualGasCost: 2_000_000_000_000n,
    effectiveGasPrice: 6_000_000n,
    l1Fee: 4_000_000_000n,
    operationBytes: 1_000,
    bundleBytes: 4_000,
    bundleGasUsed: 500_000n,
    bundleOperationsGasUsed: 600_000n
  }

  it.each(
    [
      {
        name: "sponsored by Alchemy's bundler: its share of the bundle's gas and L1 fee, and the 8% fee",
        input: { decided: "sponsored", sponsorship: "bundler", circleUsdc: null, included },
        expected: { payer: "sponsored", wei: 1_621_080_000_000n, usdc: null }
      },
      {
        name: "sponsored by Alchemy's bundler, alone in a bundle without calldata: all its gas, no L1 share",
        input: {
          decided: "sponsored",
          sponsorship: "bundler",
          circleUsdc: null,
          included: { ...included, bundleBytes: 0, operationBytes: 0, bundleOperationsGasUsed: 300_000n }
        },
        expected: { payer: "sponsored", wei: 3_240_000_000_000n, usdc: null }
      },
      {
        name: "sponsored by Alchemy's bundler, no operation gas read: the whole bundle's",
        input: {
          decided: "sponsored",
          sponsorship: "bundler",
          circleUsdc: null,
          included: { ...included, bundleBytes: 0, operationBytes: 0, bundleOperationsGasUsed: 0n }
        },
        expected: { payer: "sponsored", wei: 3_240_000_000_000n, usdc: null }
      },
      {
        name: "sponsored by Alchemy's paymaster: what it paid, and the 8% fee",
        input: { decided: "sponsored", sponsorship: "paymaster", circleUsdc: null, included },
        expected: { payer: "sponsored", wei: 2_160_000_000_000n, usdc: null }
      },
      {
        name: "sponsored where nothing sponsors: the account's own ETH",
        input: { decided: "sponsored", sponsorship: "none", circleUsdc: null, included },
        expected: { payer: "account", wei: 2_000_000_000_000n, usdc: null }
      },
      {
        name: "paid through Circle's paymaster: the USDC it took, and the gas's ETH worth",
        input: { decided: "usdc", sponsorship: "paymaster", circleUsdc: 6_120_000n, included },
        expected: { payer: "usdc", wei: 2_000_000_000_000n, usdc: 6_120_000n }
      },
      {
        name: "paid through Circle's paymaster, its transfer not found: the ETH worth alone",
        input: { decided: "usdc", sponsorship: "bundler", circleUsdc: null, included },
        expected: { payer: "usdc", wei: 2_000_000_000_000n, usdc: null }
      }
    ] as const
  )("$name", ({ expected, input }) => {
    assert.deepStrictEqual(operationCost(input), expected)
  })
})

describe("costUsd", () => {
  it.each(
    [
      {
        name: "USDC Circle took: exactly that",
        cost: { payer: "usdc", wei: 2_000_000_000_000n, usdc: 6_120_000n },
        ethUsd: 300_000_000_000n,
        expected: 6.12
      },
      {
        name: "ETH at its price",
        cost: { payer: "sponsored", wei: 1_000_000_000_000_000n, usdc: null },
        ethUsd: 300_000_000_000n,
        expected: 3
      },
      {
        name: "ETH without a price: unknown",
        cost: { payer: "sponsored", wei: 1_000_000_000_000_000n, usdc: null },
        ethUsd: null,
        expected: null
      }
    ] as const
  )("$name", ({ cost, ethUsd, expected }) => {
    assert.strictEqual(costUsd(cost, ethUsd), expected)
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
