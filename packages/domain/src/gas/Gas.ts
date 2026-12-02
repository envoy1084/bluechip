/**
 * Who pays an operation's gas: bluechip (sponsored, within the user's plan, through Alchemy's Gas Manager) or the
 * account itself in USDC (Circle's Paymaster). Safety never waits on a budget; owner operations stay sponsored (paying
 * them in USDC would put a second signature on every lock); trades follow the user's gas setting.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"

/**
 * The user's gas setting for trades: sponsored while the month's budget lasts, then USDC (`sponsoredFirst`, the
 * default); always USDC (`usdcOnly`); or sponsored only, trades waiting when the budget is spent (`sponsoredOnly`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const GasMode = Schema.Literals(["sponsoredFirst", "usdcOnly", "sponsoredOnly"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type GasMode = typeof GasMode.Type

/**
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const DEFAULT_GAS_MODE: GasMode = "sponsoredFirst"

/**
 * Who pays one operation: bluechip (`sponsored`), the person's cash through Circle's paymaster (`usdc`), or the
 * account in ETH (`account`: what a "sponsored" operation is on a deployment that sponsors nothing, as the local
 * chain). Decisions only ever pick `sponsored` or `usdc`; `account` is what was recorded.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Payer = Schema.Literals(["sponsored", "usdc", "account"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Payer = typeof Payer.Type

/**
 * What an operation is, for who pays it: protecting the account (cancel a recovery, revoke or pause an agent, remove
 * an owner after a recovery), an owner operation (lock, change or renew an agent, add an owner), or a trade.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const OperationKind = Schema.Literals(["safety", "owner", "trade"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type OperationKind = typeof OperationKind.Type

/**
 * Who pays an operation of `kind`, or `wait` (a trade in `sponsoredOnly` once the budget is spent, or with USDC
 * payments switched off for the user).
 *
 * **Example** (A trade after the month's budget)
 *
 * ```ts import.meta.vitest
 * import { payerFor } from "@bluechip/domain/gas/Gas"
 *
 * payerFor("trade", "sponsoredFirst", { sponsoredLeft: false, usdcAllowed: true }) // => "usdc"
 * ```
 *
 * @stability unstable
 * @category decisions
 * @since 0.0.0
 */
export const payerFor = (
  kind: OperationKind,
  mode: GasMode,
  budget: { readonly sponsoredLeft: boolean; readonly usdcAllowed: boolean }
): Payer | "wait" => {
  if (kind !== "trade") return "sponsored"
  if (mode === "usdcOnly") return budget.usdcAllowed ? "usdc" : "wait"
  if (budget.sponsoredLeft) return "sponsored"
  return mode === "sponsoredFirst" && budget.usdcAllowed ? "usdc" : "wait"
}
