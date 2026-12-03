/**
 * What the paid plans cost, prepaid in USDC from the account: a month, or a year at ten months' price.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Usdc } from "../market/Units.ts"

/**
 * How long a payment buys a plan for.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const BillingPeriod = Schema.Literals(["month", "year"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type BillingPeriod = typeof BillingPeriod.Type

/**
 * Each paid plan's price for each billing period, in USDC.
 *
 * **Example** (Plus for a year)
 *
 * ```ts import.meta.vitest
 * import { PRICES } from "@bluechip/domain/plans/Prices"
 *
 * PRICES.plus.year // => 90_000_000n
 * ```
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PRICES: { readonly [Plan in "plus" | "pro"]: { readonly [Period in BillingPeriod]: Usdc } } = {
  plus: { month: Usdc.make(BigInt(9_000_000)), year: Usdc.make(BigInt(90_000_000)) },
  pro: { month: Usdc.make(BigInt(29_000_000)), year: Usdc.make(BigInt(290_000_000)) }
}
