/**
 * What an operation offers per gas, as Base prices its blocks.
 *
 * @since 0.0.0
 */

/**
 * The tip an operation offers: 0.001 gwei, Base's usual.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const TIP_WEI = BigInt(1_000_000)

/**
 * Fees as Base prices a block: twice its base fee plus the tip, so the operation still lands after the base fee
 * doubles. A bundler's own default can be far more (a local chain suggests a 1 gwei tip, a thousand times Base's).
 *
 * **Example** (Base's usual 0.01 gwei base fee)
 *
 * ```ts import.meta.vitest
 * import { baseFees } from "@bluechip/chain/gas/Fees"
 *
 * baseFees(10_000_000n) // => { maxFeePerGas: 21000000n, maxPriorityFeePerGas: 1000000n }
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const baseFees = (
  baseFee: bigint
): { readonly maxFeePerGas: bigint; readonly maxPriorityFeePerGas: bigint } => ({
  maxFeePerGas: baseFee * BigInt(2) + TIP_WEI,
  maxPriorityFeePerGas: TIP_WEI
})
