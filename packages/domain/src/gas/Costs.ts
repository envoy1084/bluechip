/**
 * What an operation's gas costs: the most it can cost before it's sent (what a sponsored budget holds for it), and
 * what it was charged, and to whom, once its receipt is read (`operationCost`).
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
 * How a deployment sponsors (`GAS_SPONSORSHIP`): Alchemy's bundler pays the bundle (`bundler`, zero fees on the
 * operation), Alchemy's paymaster pays the operation (`paymaster`), or nothing does (`none`: the account pays in ETH).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Sponsorship = "bundler" | "paymaster" | "none"

/**
 * What an included operation was charged, and to whom: `wei` is bluechip's bill when sponsored (Alchemy's fee in),
 * the account's ETH when it paid itself, and the gas's worth in ETH when Circle took it in USDC, `usdc` that exact USDC.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface OperationCost {
  readonly payer: Payer
  readonly wei: bigint
  readonly usdc: bigint | null
}

/**
 * What an included operation was charged, from who was to pay (decided before it was sent), how the deployment
 * sponsors, and its receipt:
 *
 * - **Alchemy's bundler**: the operation paid nothing, so its charge is its share of settling the bundle (the bundle's
 *   gas by the operation's share of the bundle's operations' gas, at its price, plus its share of the L1 fee by
 *   calldata) and Alchemy's fee.
 * - **Alchemy's paymaster**: what the paymaster paid for it (`actualGasCost`) and Alchemy's fee.
 * - **Circle's paymaster**: the USDC it took (`circleUsdc`, read from the operation's transfers), with its ETH worth.
 * - **Nothing sponsoring**: the account paid `actualGasCost` in ETH.
 *
 * **Example** (Alone in a bundle Alchemy's bundler paid)
 *
 * ```ts import.meta.vitest
 * import { operationCost } from "@bluechip/domain/gas/Costs"
 *
 * operationCost({
 *   decided: "sponsored",
 *   sponsorship: "bundler",
 *   circleUsdc: null,
 *   included: {
 *     actualGasUsed: 300_000n,
 *     actualGasCost: 0n,
 *     effectiveGasPrice: 6_000_000n,
 *     l1Fee: 4_000_000_000n,
 *     operationBytes: 1_000,
 *     bundleBytes: 1_000,
 *     bundleGasUsed: 250_000n,
 *     bundleOperationsGasUsed: 300_000n
 *   }
 * }) // => { payer: "sponsored", wei: 1624320000000n, usdc: null }
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const operationCost = (input: {
  readonly decided: Payer
  readonly sponsorship: Sponsorship
  readonly circleUsdc: bigint | null
  readonly included: {
    readonly actualGasUsed: bigint
    readonly actualGasCost: bigint
    readonly effectiveGasPrice: bigint
    readonly l1Fee: bigint
    readonly operationBytes: number
    readonly bundleBytes: number
    /** The bundle transaction's gas. */
    readonly bundleGasUsed: bigint
    /** Every operation's `actualGasUsed` in the bundle, this one's included. */
    readonly bundleOperationsGasUsed: bigint
  }
}): OperationCost => {
  const { included } = input
  if (input.decided === "usdc") return { payer: "usdc", wei: included.actualGasCost, usdc: input.circleUsdc }
  if (input.decided === "account" || input.sponsorship === "none") {
    return { payer: "account", wei: included.actualGasCost, usdc: null }
  }
  if (input.sponsorship === "paymaster") {
    return { payer: "sponsored", wei: withFee(included.actualGasCost), usdc: null }
  }

  const execution = included.bundleGasUsed * included.effectiveGasPrice
  const executionShare = included.bundleOperationsGasUsed === BigInt(0)
    ? execution
    : execution * included.actualGasUsed / included.bundleOperationsGasUsed
  const l1Share = included.bundleBytes === 0
    ? BigInt(0)
    : included.l1Fee * BigInt(included.operationBytes) / BigInt(included.bundleBytes)
  return { payer: "sponsored", wei: withFee(executionShare + l1Share), usdc: null }
}

/**
 * An operation's charge in US dollars: the USDC Circle took, exactly, or its wei at ETH's price; `null` when it was
 * charged in ETH and ETH's price isn't known.
 *
 * **Example** (0.001 ETH at $3,000)
 *
 * ```ts import.meta.vitest
 * import { costUsd } from "@bluechip/domain/gas/Costs"
 *
 * costUsd({ payer: "sponsored", wei: 1_000_000_000_000_000n, usdc: null }, 300_000_000_000n) // => 3
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const costUsd = (cost: OperationCost, ethUsd: bigint | null): number | null => {
  if (cost.usdc !== null) return Number(cost.usdc) / 1_000_000
  return ethUsd === null ? null : usdOfWei(cost.wei, ethUsd)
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
