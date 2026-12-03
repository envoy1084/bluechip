/**
 * What an agent's trade costs in execution gas, per route shape, as measured on a Base fork
 * (`research/v1/04-trade-guard.md`, the swaps with their approvals), and the least call gas an operation asks for.
 * The route planner scores candidates with these; operations ask for at least `swapCallGas` per swap, since a swap's
 * estimate comes in short (Aerodrome's swap hook records each swap only when enough gas is left, and reverts otherwise).
 *
 * @since 0.0.0
 */

/**
 * A route's shape, for its gas.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RouteShape = "single" | "path" | "switch" | "kyber" | "zeroEx"

/**
 * Each shape's execution gas, its swap with its approve; an aggregator's is its route over one pool (a longer route
 * costs more, which its quote's own estimate says).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SHAPE_GAS: Readonly<Record<RouteShape, bigint>> = {
  single: BigInt(249_000),
  path: BigInt(663_000),
  switch: BigInt(426_000),
  kyber: BigInt(325_000),
  zeroEx: BigInt(330_000)
}

/**
 * The gas Aerodrome's swap hook needs left after a swap, or it reverts ("IG"): about 250,000 on Base (a plain swap
 * from a wallet needs a 512,000 limit for the 379,000 it uses), and more as a swap crosses more ticks (549,000 for a
 * $100 buy reverted on a fork of Base), so twice that. Unused call gas costs a tenth of itself (EntryPoint v0.7).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SWAP_HOOK_HEADROOM = BigInt(600_000)

/**
 * The least call gas one swap of `shape` asks for: its measured gas and the swap hook's headroom, and never less than
 * twice its measured gas (a path's hops each leave the hook its room).
 *
 * **Example** (A single pool's swap)
 *
 * ```ts import.meta.vitest
 * import { swapCallGas } from "@bluechip/chain/market/Gas"
 *
 * swapCallGas("single") // => 849_000n
 * swapCallGas("path") // => 1_326_000n
 * ```
 *
 * @stability unstable
 * @category gas
 * @since 0.0.0
 */
export const swapCallGas = (shape: RouteShape): bigint => {
  const withHeadroom = SHAPE_GAS[shape] + SWAP_HOOK_HEADROOM
  const doubled = SHAPE_GAS[shape] * BigInt(2)
  return withHeadroom > doubled ? withHeadroom : doubled
}

/**
 * The guard's own gas around an operation, by what it reads: the traded stocks only, or the whole portfolio
 * (`contracts/snapshots/TradeGuardForkTest.json`: 135k for a trader's buy, 233k over 13 stocks; with room for more
 * held stocks).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GUARD_GAS = { traded: BigInt(150_000), portfolio: BigInt(260_000) } as const

/**
 * The least call gas an agent's operation asks for: each swap's `swapCallGas`, and the guard's.
 *
 * @stability unstable
 * @category gas
 * @since 0.0.0
 */
export const guardedCallGas = (shapes: ReadonlyArray<RouteShape>, scope: keyof typeof GUARD_GAS): bigint =>
  shapes.reduce((total, shape) => total + swapCallGas(shape), GUARD_GAS[scope])
