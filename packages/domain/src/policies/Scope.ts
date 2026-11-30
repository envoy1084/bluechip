/**
 * What `TradeGuard` reads for an agent: only the stocks it trades, and Chainlink only for those that moved (`traded`),
 * or every stock you hold (`portfolio`). An agent's rules decide it: a rule about the whole portfolio needs the whole
 * portfolio valued; rules about each trade don't, and cost about half the gas.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import type { Entries } from "./Policy.ts"

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const GuardScope = Schema.Literals(["traded", "portfolio"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type GuardScope = typeof GuardScope.Type

/**
 * The rules that judge the whole portfolio: the most in one stock, the cash kept, and the target mix.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PORTFOLIO_RULES = ["stockCap", "cashReserve", "rebalance"] as const

/**
 * The scope a session's rules need.
 *
 * **Example** (A Stop-loss guard's rules)
 *
 * ```ts import.meta.vitest
 * import { scopeOf } from "@bluechip/domain/policies/Scope"
 *
 * scopeOf([{ id: "stopLossFloor", config: { floors: [] } }]) // => "traded"
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const scopeOf = (policies: Entries): GuardScope =>
  policies.some((entry) => (PORTFOLIO_RULES as ReadonlyArray<string>).includes(entry.id)) ? "portfolio" : "traded"
