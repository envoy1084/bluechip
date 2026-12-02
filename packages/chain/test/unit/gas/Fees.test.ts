import { baseFees } from "@bluechip/chain/gas/Fees"
import { assert, describe, it } from "@effect/vitest"

describe("baseFees", () => {
  it.each([
    {
      name: "Base's usual 0.01 gwei",
      baseFee: 10_000_000n,
      expected: { maxFeePerGas: 21_000_000n, maxPriorityFeePerGas: 1_000_000n }
    },
    {
      name: "no base fee: the tip alone",
      baseFee: 0n,
      expected: { maxFeePerGas: 1_000_000n, maxPriorityFeePerGas: 1_000_000n }
    }
  ])("$name", ({ baseFee, expected }) => {
    assert.deepStrictEqual(baseFees(baseFee), expected)
  })
})
