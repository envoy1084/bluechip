/**
 * What a swap is from its two tokens: a buy (USDC for a stock), a sale (a stock for USDC) or a switch (one stock for
 * another, through USDC), as `TradePolicy` classifies each pair of an operation.
 *
 * @since 0.0.0
 */
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import type { Asset } from "../policies/Rebalance.ts"

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const PairKind = Schema.Literals(["buy", "sell", "switch"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type PairKind = typeof PairKind.Type

/**
 * The kind of a swap of `tokenIn` for `tokenOut`, or why it isn't one bluechip makes: the same token both sides, or
 * USDC for USDC.
 *
 * **Example** (One stock for another)
 *
 * ```ts import.meta.vitest
 * import { pairKind } from "@bluechip/domain/trading/Pair"
 * import * as Result from "effect/Result"
 *
 * Result.getOrThrow(pairKind("AAPL", "NVDA")) // => "switch"
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const pairKind = (tokenIn: Asset, tokenOut: Asset): Result.Result<PairKind, string> => {
  if (tokenIn === tokenOut) return Result.fail("A swap needs two different tokens.")
  if (tokenIn === "USDC") return Result.succeed("buy")
  if (tokenOut === "USDC") return Result.succeed("sell")
  return Result.succeed("switch")
}
