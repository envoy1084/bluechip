/**
 * A plan of several trades sent as few operations as its agent's rules allow: one operation (a wave) carries at most
 * one leg per stock, since the agent's onchain rules judge each stock's net move in an operation and two pieces of one
 * split trade would net past its most at once; at most `MAX_WAVE_TRADES` trades, since `TradeGuard` reads at most 8
 * venue calls an operation (the sender plans a wave's split routes as single ones until they fit, `unsplitFor`); and
 * buys within the cash one operation may spend.
 *
 * @since 0.0.0
 */
import type { Leg } from "./Intent.ts"

/**
 * The most trades in one wave: `TradeGuard` reads at most 8 venue calls an operation (`MAX_LEGS` in its agent
 * configuration), and every trade takes at least one. A route split across two venues takes two, so a full wave's
 * splits are planned again as single routes when it would pass 8 (`unsplitFor` in `trading/Route.ts`).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_WAVE_TRADES = 8

/**
 * `legs` in waves, one operation each, in order: each leg joins the first wave without its stock, with room for one
 * more trade, and (given `maxBuyCash`) whose buys it keeps within it; a buy of a number of shares counts as the whole
 * of it, since its cost isn't known. Each wave lists its sells before its buys, so their cash is there for the buys.
 * Grouping a wave's legs again gives the same waves.
 *
 * **Example** (A rebalance split through its most at once)
 *
 * ```ts import.meta.vitest
 * import { waves } from "@bluechip/domain/intents/Batch"
 *
 * const leg = (symbol: string, side: "buy" | "sell") => ({ symbol, side, amount: { usdc: 1n } }) as never
 * waves([leg("AAPL", "buy"), leg("AAPL", "buy"), leg("NVDA", "sell")]).map((wave) => wave.length)
 * // => [2, 1]
 * ```
 *
 * @stability unstable
 * @category planning
 * @since 0.0.0
 */
export const waves = (
  legs: ReadonlyArray<Leg>,
  options?: { readonly maxBuyCash?: bigint | undefined }
): ReadonlyArray<ReadonlyArray<Leg>> => {
  const most = options?.maxBuyCash
  const cashOf = (leg: Leg): bigint =>
    leg.side !== "buy" ? BigInt(0) : "usdc" in leg.amount ? leg.amount.usdc : most ?? BigInt(0)
  const cash = (wave: ReadonlyArray<Leg>) => wave.reduce((sum, leg) => sum + cashOf(leg), BigInt(0))

  const grouped: Array<Array<Leg>> = []
  for (const leg of legs) {
    const wave = grouped.find((candidate) =>
      candidate.length < MAX_WAVE_TRADES && !candidate.some((other) => other.symbol === leg.symbol) &&
      (most === undefined || cash(candidate) + cashOf(leg) <= most)
    )
    if (wave === undefined) grouped.push([leg])
    else wave.push(leg)
  }
  const side = (wave: ReadonlyArray<Leg>, wanted: Leg["side"]) => wave.filter((leg) => leg.side === wanted)
  return grouped.map((wave) => [...side(wave, "sell"), ...side(wave, "switch"), ...side(wave, "buy")])
}
