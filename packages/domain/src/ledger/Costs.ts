/**
 * What a trade cost beyond the stock itself: the pool's fee and slippage, both in USDC, from what the trade recorded
 * (the fill, and Chainlink's price it was checked against). Gas is paid in ETH and kept apart.
 *
 * @since 0.0.0
 */
import { type Price, type Shares, Usdc, valueOf } from "../market/Units.ts"

const PIPS = BigInt(1_000_000)

/**
 * The pool's fee on a trade, in USDC, rounded down: Aerodrome's pools take `feePips` millionths of what goes in.
 * A buy puts USDC in, so the fee is that part of it; a sale puts shares in, so the fee is the shares' part valued at
 * what the rest fetched.
 *
 * **Example** (A $100 buy in a 0.05% pool)
 *
 * ```ts import.meta.vitest
 * import { poolFee } from "@bluechip/domain/ledger/Costs"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * poolFee("buy", Usdc.make(100_000_000n), 500) // => 50_000n
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const poolFee = (side: "buy" | "sell", usdc: Usdc, feePips: number): Usdc => {
  const fee = BigInt(feePips)
  if (fee <= BigInt(0) || fee >= PIPS) return Usdc.make(BigInt(0))
  return Usdc.make(side === "buy" ? (usdc * fee) / PIPS : (usdc * fee) / (PIPS - fee))
}

/**
 * The fee a route takes, in millionths of what goes in: each leg's hops compounded (each pool takes its part of what
 * the last one passed on), the legs weighted by what each takes in. A leg whose pools aren't known (an aggregator's,
 * `null`) takes nothing here: what it cost shows as slippage instead.
 *
 * **Example** (A path through two 0.3% pools, and a single 0.05% pool beside it with half as much)
 *
 * ```ts import.meta.vitest
 * import { routeFeePips } from "@bluechip/domain/ledger/Costs"
 *
 * routeFeePips([{ amountIn: 2n, hopFeesPips: [3_000, 3_000] }]) // => 5_991
 * routeFeePips([
 *   { amountIn: 2_000_000n, hopFeesPips: [3_000, 3_000] },
 *   { amountIn: 1_000_000n, hopFeesPips: [500] }
 * ]) // => 4_160
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const routeFeePips = (
  legs: ReadonlyArray<{ readonly amountIn: bigint; readonly hopFeesPips: ReadonlyArray<number> | null }>
): number => {
  const total = legs.reduce((sum, leg) => sum + leg.amountIn, BigInt(0))
  if (total <= BigInt(0)) return 0
  const taken = legs.reduce((sum, leg) => {
    const kept = (leg.hopFeesPips ?? []).reduce((left, fee) => (left * (PIPS - BigInt(fee))) / PIPS, PIPS)
    return sum + leg.amountIn * (PIPS - kept)
  }, BigInt(0))
  return Number(taken / total)
}

/**
 * How much worse the fill was than Chainlink's price, in USDC, beyond the pool's fee: a buyer paying more than the
 * shares were worth at `reference`, a seller getting less. Negative when the fill was better than Chainlink.
 *
 * **Example** (A buy of $100 that got $99.80 of shares, $0.05 of it the fee)
 *
 * ```ts import.meta.vitest
 * import { slippage } from "@bluechip/domain/ledger/Costs"
 * import { Price, Shares, Usdc } from "@bluechip/domain/market/Units"
 *
 * slippage({
 *   side: "buy",
 *   usdc: Usdc.make(100_000_000n),
 *   shares: Shares.make(998_000_000n),
 *   reference: Price.make(1_000_000_000n),
 *   fee: Usdc.make(50_000n)
 * })
 * // => 150_000n
 * ```
 *
 * @stability unstable
 * @category costs
 * @since 0.0.0
 */
export const slippage = (trade: {
  readonly side: "buy" | "sell"
  readonly usdc: Usdc
  readonly shares: Shares
  readonly reference: Price
  readonly fee: Usdc
}): bigint => {
  const worth = valueOf(trade.shares, trade.reference)
  const gap = trade.side === "buy" ? trade.usdc - worth : worth - trade.usdc
  return gap - trade.fee
}
