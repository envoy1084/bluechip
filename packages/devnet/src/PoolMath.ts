/**
 * Slipstream's price arithmetic for the devnet's pools: a pool's `sqrtPriceX96` from its two tokens' dollar prices,
 * the tick it sits in, a range around it, and the liquidity that puts a given amount in it. Pure.
 *
 * @since 0.0.0
 */

const Q96 = BigInt(2) ** BigInt(96)
const TEN = BigInt(10)

/**
 * One side of a pool: its token's dollar price (8 decimals, as Chainlink's feeds) and decimals.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Side {
  readonly price: bigint
  readonly decimals: number
}

/**
 * The integer square root, rounded down.
 *
 * **Example** (Square roots)
 *
 * ```ts import.meta.vitest
 * import { sqrt } from "@bluechip/devnet/PoolMath"
 *
 * sqrt(16n) // => 4n
 * sqrt(17n) // => 4n
 * ```
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const sqrt = (value: bigint): bigint => {
  if (value < BigInt(2)) return value

  let root = value
  let next = (root + BigInt(1)) / BigInt(2)
  while (next < root) {
    root = next
    next = (root + value / root) / BigInt(2)
  }
  return root
}

/**
 * The `sqrtPriceX96` of a pool of `token0` and `token1` at their dollar prices. The pool's price is token1's units
 * per unit of token0: `price0 × 10^decimals1 / (price1 × 10^decimals0)`.
 *
 * **Example** (USDC and a $150 stock)
 *
 * ```ts import.meta.vitest
 * import { sqrtPriceX96Of } from "@bluechip/devnet/PoolMath"
 *
 * // 10^8 / (150 × 10^6) stock units per USDC unit.
 * sqrtPriceX96Of({ price: 100_000_000n, decimals: 6 }, { price: 15_000_000_000n, decimals: 8 })
 * // => 64689523806083061751132589430n
 * ```
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const sqrtPriceX96Of = (token0: Side, token1: Side): bigint =>
  sqrt(
    (token0.price * TEN ** BigInt(token1.decimals) * Q96 * Q96) / (token1.price * TEN ** BigInt(token0.decimals))
  )

/**
 * The tick a `sqrtPriceX96` sits in, rounded down.
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const tickOf = (sqrtPriceX96: bigint): number => {
  const ratio = (Number(sqrtPriceX96) / Number(Q96)) ** 2
  return Math.floor(Math.log(ratio) / Math.log(1.0001))
}

/**
 * A range of `width` ticks either side of `tick`, both ends on the pool's tick spacing.
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const rangeAround = (tick: number, width: number, spacing: number) => ({
  lower: Math.floor((tick - width) / spacing) * spacing,
  upper: Math.ceil((tick + width) / spacing) * spacing
})

/**
 * How many units of a token are worth `usdc` (USDC units, 6 decimals) at its price.
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const unitsWorth = (usdc: bigint, side: Side): bigint =>
  (usdc * TEN ** BigInt(side.decimals) * TEN ** BigInt(2)) / side.price

/**
 * The liquidity that puts about `amount0` units of token0 into a position from the current price up to `upperTick`:
 * `L = amount0 × √P × √Pb / (√Pb − √P)`. Sized with floating point, since only the order of magnitude matters; the
 * pool works out the exact amounts.
 *
 * @stability unstable
 * @category math
 * @since 0.0.0
 */
export const liquidityFor = (amount0: bigint, sqrtPriceX96: bigint, upperTick: number): bigint => {
  const current = Number(sqrtPriceX96) / Number(Q96)
  const upper = Math.sqrt(1.0001 ** upperTick)
  return BigInt(Math.floor((Number(amount0) * current * upper) / (upper - current)))
}
