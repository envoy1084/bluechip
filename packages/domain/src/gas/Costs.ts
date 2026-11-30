/**
 * What an operation's gas costs: the most it can cost before it's sent (what a sponsored budget holds for it), and
 * what it cost once its receipt is read. Under Alchemy's bundler sponsorship the receipt's `actualGasCost` is 0 (the
 * bundler paid), so a sponsored operation's cost is its gas at the bundle's price, plus its share of the bundle's L1
 * fee by calldata, plus Alchemy's fee; one paid in USDC cost what the account paid.
 *
 * @since 0.0.0
 */
import type { Payer } from "./Gas.ts"

/**
 * Alchemy's fee on sponsored gas, in basis points: 8%.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ALCHEMY_FEE_BPS = 800

const BPS = BigInt(10_000)

/**
 * The most an operation can cost, in wei: every gas limit at the most it pays per gas, plus its L1 fee, plus
 * Alchemy's fee when sponsored.
 *
 * **Example** (A sponsored trade)
 *
 * ```ts import.meta.vitest
 * import { maxCostWei } from "@bluechip/domain/gas/Costs"
 *
 * maxCostWei({ gasLimits: 1_000_000n, maxFeePerGas: 10_000_000n, l1Fee: 1_000_000_000n, payer: "sponsored" })
 * // => 10801080000000n
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const maxCostWei = (operation: {
  readonly gasLimits: bigint
  readonly maxFeePerGas: bigint
  readonly l1Fee: bigint
  readonly payer: Payer
}): bigint => {
  const cost = operation.gasLimits * operation.maxFeePerGas + operation.l1Fee
  return operation.payer === "sponsored" ? withFee(cost) : cost
}

/**
 * What an included operation cost, in wei: a sponsored one's gas at the bundle's price, its share of the bundle's L1
 * fee by calldata and Alchemy's fee; a USDC one's `actualGasCost`.
 *
 * **Example** (A sponsored operation, a quarter of its bundle's calldata)
 *
 * ```ts import.meta.vitest
 * import { costWei } from "@bluechip/domain/gas/Costs"
 *
 * costWei({
 *   payer: "sponsored",
 *   actualGasUsed: 277_249n,
 *   actualGasCost: 0n,
 *   effectiveGasPrice: 6_000_000n,
 *   l1Fee: 4_000_000_000n,
 *   operationBytes: 1_000,
 *   bundleBytes: 4_000
 * }) // => 1797653520000n
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const costWei = (included: {
  readonly payer: Payer
  readonly actualGasUsed: bigint
  readonly actualGasCost: bigint
  readonly effectiveGasPrice: bigint
  readonly l1Fee: bigint
  readonly operationBytes: number
  readonly bundleBytes: number
}): bigint => {
  if (included.payer === "usdc") return included.actualGasCost
  const share = included.bundleBytes === 0
    ? BigInt(0)
    : included.l1Fee * BigInt(included.operationBytes) / BigInt(included.bundleBytes)
  return withFee(included.actualGasUsed * included.effectiveGasPrice + share)
}

/**
 * Wei in US dollars at ETH's price (8 decimals, as Chainlink's feed gives it), to the cent's hundredth.
 *
 * **Example** (0.001 ETH at $3,000)
 *
 * ```ts import.meta.vitest
 * import { usdOfWei } from "@bluechip/domain/gas/Costs"
 *
 * usdOfWei(1_000_000_000_000_000n, 300_000_000_000n) // => 3
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const usdOfWei = (wei: bigint, ethUsd: bigint): number =>
  Number(wei * ethUsd / BigInt(10) ** BigInt(22)) / 10_000

const withFee = (wei: bigint): bigint => (wei * (BPS + BigInt(ALCHEMY_FEE_BPS)) + BPS - BigInt(1)) / BPS
