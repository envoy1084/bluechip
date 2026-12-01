/**
 * The five kinds a refused trade falls into, as people are told them and analytics counts them: over its limits, a
 * price check, prices or markets, not allowed, or a route that didn't add up.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import type { PolicyId } from "../policies/AgentSpec.ts"

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const RefusalKind = Schema.Literals(["limits", "price", "markets", "not_allowed", "route"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RefusalKind = typeof RefusalKind.Type

// The guard's own checks, by error; a rule's error is judged by its rule.
const GUARD_ERRORS: Readonly<Record<string, RefusalKind>> = {
  OverMaxCash: "limits",
  OverDailyCash: "limits",
  PricesStale: "markets",
  PriceUnavailable: "markets",
  PausedTradingOff: "markets",
  SequencerDown: "markets",
  ReadFailed: "markets",
  NoCashSide: "route",
  CashWithoutAsset: "route",
  AllowanceLeft: "route",
  UnreadableLeg: "route"
}

const POLICIES: Readonly<Partial<Record<PolicyId, RefusalKind>>> = {
  tradeSize: "limits",
  stockCap: "limits",
  cashReserve: "limits",
  unitLimits: "limits",
  tradesPerDay: "limits",
  gasBudget: "limits",
  fairPrice: "price",
  slippageBudget: "price",
  stopLossFloor: "price"
}

/**
 * The kind of a refusal by `policy` with `error` (the guard's or a rule's, `null` when validation refused it without
 * one): the guard's checks by their error, a rule by its policy, anything else not allowed.
 *
 * **Example** (Over the most at once)
 *
 * ```ts import.meta.vitest
 * import { refusalKind } from "@bluechip/domain/intents/RefusalKind"
 *
 * refusalKind("tradeSize", "OverMaxCash") // => "limits"
 * ```
 *
 * @stability unstable
 * @category refusals
 * @since 0.0.0
 */
export const refusalKind = (policy: PolicyId, error: string | null): RefusalKind =>
  (error === null ? undefined : GUARD_ERRORS[error]) ?? POLICIES[policy] ?? "not_allowed"
