/**
 * Base's fees on the devnet, so gas budgets behave as they do on Base.
 *
 * @since 0.0.0
 */

/**
 * The devnet's base fee: Base's usual 0.01 gwei.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BASE_FEE_WEI = BigInt(10_000_000)

/**
 * Fees for a user operation priced as on Base: twice the base fee, plus a 0.001 gwei tip.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BASE_FEES = {
  maxFeePerGas: BASE_FEE_WEI * BigInt(2) + BigInt(1_000_000),
  maxPriorityFeePerGas: BigInt(1_000_000)
} as const
