/**
 * bluechip's fee on a trade: a rate in basis points (the plan's `trading.feeBps`), paid by one transfer to bluechip,
 * the operation's last call. A buy pays it from the amount you put in, a sale from what it brings, a switch from cash
 * on the value it sells; an operation of several trades pays it once, on its larger side, as the contracts measure
 * it. Every amount rounds down, so no one pays more than the rate.
 *
 * @since 0.0.0
 */
import { Usdc } from "../market/Units.ts"

const BPS = BigInt(10_000)

/**
 * The fee at `bps` on `amount`, rounded down.
 *
 * **Example** (30 bps of $1,000)
 *
 * ```ts import.meta.vitest
 * import { feeOn } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * feeOn(Usdc.make(1_000_000_000n), 30) // => 3_000_000n
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const feeOn = (amount: Usdc, bps: number): Usdc => Usdc.make(amount * BigInt(bps) / BPS)

/**
 * A buy of `total` at `bps`, the fee taken from it: what goes into the swap and the fee, adding up to `total`, the fee
 * at most `bps` of what is bought with.
 *
 * **Example** ($100 at 30 bps)
 *
 * ```ts import.meta.vitest
 * import { buyOf } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * buyOf(Usdc.make(100_000_000n), 30) // => { amountIn: 99_700_898n, fee: 299_102n }
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const buyOf = (total: Usdc, bps: number): { readonly amountIn: Usdc; readonly fee: Usdc } => {
  const fee = total * BigInt(bps) / (BPS + BigInt(bps))
  return { amountIn: Usdc.make(total - fee), fee: Usdc.make(fee) }
}

/**
 * The side of an operation that pays its fee: the one worth more at its quotes (buys at what they put in, sales and
 * switches at what they sell), buys on a tie. The contracts measure an operation by its larger side, so charging both
 * would pay twice for one trade's worth.
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const payingSide = (
  legs: ReadonlyArray<{ readonly side: "buy" | "sell" | "switch"; readonly usdc: Usdc }>
): "buy" | "sell" => {
  const sum = (buys: boolean) =>
    legs.reduce((total, leg) => (leg.side === "buy") === buys ? total + leg.usdc : total, BigInt(0))
  return sum(true) >= sum(false) ? "buy" : "sell"
}

/**
 * One trade of an operation as its fee reads it: its side and its value (a buy's whole amount, a sale's or switch's
 * value at its quote), and, once routed, the least its route accepts (a sale's minimum out in USDC).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface FeeLeg {
  readonly side: "buy" | "sell" | "switch"
  readonly value: Usdc
}

/**
 * What each trade of an operation routes at `bps`: a buy on the paying side its amount less its fee, every other
 * trade its own amount (`undefined`: a sale or switch routes the shares it sells).
 *
 * **Example** (A buy and a smaller sale: the buy pays)
 *
 * ```ts import.meta.vitest
 * import { routedAmounts } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * routedAmounts([{ side: "buy", value: Usdc.make(100_000_000n) }, { side: "sell", value: Usdc.make(40_000_000n) }], 30)
 * // => [99_700_898n, undefined]
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const routedAmounts = (legs: ReadonlyArray<FeeLeg>, bps: number): ReadonlyArray<Usdc | undefined> => {
  const paying = payingSide(legs.map((leg) => ({ side: leg.side, usdc: leg.value })))
  return legs.map((leg) =>
    leg.side !== "buy" ? undefined : paying === "buy" ? buyOf(leg.value, bps).amountIn : leg.value
  )
}

/**
 * The fee each trade of an operation pays at `bps`, once routed: on the paying side, a buy's from its amount, a sale's
 * on its route's minimum out, a switch's on its value; nothing on the other side. They add up to the operation's one
 * fee.
 *
 * **Example** (A sale worth more than the buy: the sale pays on its minimum out)
 *
 * ```ts import.meta.vitest
 * import { legFees } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * legFees([
 *   { side: "buy", value: Usdc.make(20_000_000n), minOut: Usdc.make(0n) },
 *   { side: "sell", value: Usdc.make(100_000_000n), minOut: Usdc.make(99_000_000n) }
 * ], 30)
 * // => [0n, 297_000n]
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const legFees = (
  legs: ReadonlyArray<FeeLeg & { readonly minOut: Usdc }>,
  bps: number
): ReadonlyArray<Usdc> => {
  const paying = payingSide(legs.map((leg) => ({ side: leg.side, usdc: leg.value })))
  return legs.map((leg) => {
    if ((leg.side === "buy") !== (paying === "buy")) return Usdc.make(BigInt(0))
    if (leg.side === "buy") return buyOf(leg.value, bps).fee
    return feeOn(leg.side === "sell" ? leg.minOut : leg.value, bps)
  })
}

/**
 * Who comes out ahead on a paid plan: how much a month's trading at `fromBps` would have cost more than at `toBps`,
 * less the paid plan's monthly price; negative when the plan costs more than it saves.
 *
 * **Example** ($10,000 a month, Free's 30 bps against Plus's 15 at $9)
 *
 * ```ts import.meta.vitest
 * import { savingsOf } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * savingsOf(Usdc.make(10_000_000_000n), { fromBps: 30, toBps: 15, monthly: Usdc.make(9_000_000n) }) // => 6_000_000n
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const savingsOf = (
  traded: Usdc,
  plan: { readonly fromBps: number; readonly toBps: number; readonly monthly: Usdc }
): bigint => feeOn(traded, plan.fromBps) - feeOn(traded, plan.toBps) - plan.monthly

/**
 * How much a month's trading makes a paid plan pay for itself: the least traded at which its lower rate saves its
 * monthly price, rounded up to the cent; `null` when its rate is no lower.
 *
 * **Example** (Plus over Free: 15 bps saved, $9 a month)
 *
 * ```ts import.meta.vitest
 * import { breakEven } from "@bluechip/domain/trading/Fees"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * breakEven({ fromBps: 30, toBps: 15, monthly: Usdc.make(9_000_000n) }) // => 6_000_000_000n
 * ```
 *
 * @stability unstable
 * @category fees
 * @since 0.0.0
 */
export const breakEven = (
  plan: { readonly fromBps: number; readonly toBps: number; readonly monthly: Usdc }
): Usdc | null => {
  const saved = BigInt(plan.fromBps - plan.toBps)
  if (saved <= BigInt(0)) return null
  const cent = BigInt(10_000)
  const exact = (plan.monthly * BPS + saved - BigInt(1)) / saved
  return Usdc.make((exact + cent - BigInt(1)) / cent * cent)
}
