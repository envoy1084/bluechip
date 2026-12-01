// What a rule says when it refuses a trade, in the chain's own words: the guard's checks and the rules' errors from
// `@bluechip/chain`, and the session's other policies' sentences as `refusalOf` words them, so a preview refusal reads as the
// server's would.
import { GUARD_CHECKS } from "@bluechip/chain/policies/Refusals"
import { RULES } from "@bluechip/chain/policies/Rules"
import type { Decision } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { PolicyId } from "@bluechip/domain/policies/AgentSpec"

// The session policies that refuse without an error of their own.
const SESSION: Readonly<Partial<Record<PolicyId, string>>> = {
  trade: "Not a trade it may make: another stock or venue, the other direction, or over its most at once or a day.",
  tradesPerDay: "It has made all of today's trades.",
  gasBudget: "It has used today's gas."
}

/** A refusal by `policy`: its guard check or rule `error` about `stock`, or its session policy's sentence. */
export const refusal = (
  policy: PolicyId,
  error: string | null,
  stock: StockSymbol | null
): Extract<Decision, { _tag: "Refused" }> => {
  const named = stock ?? "a stock"
  const sentence = error === null ?
    SESSION[policy] :
    GUARD_CHECKS[error]?.message(named) ??
      RULES.find((rule) => rule.policy === policy)?.errors[error]?.(named)
  if (sentence === undefined) throw new Error(`No refusal for ${policy} ${error}`)
  return { _tag: "Refused", policy, error, stock: error === null ? null : stock, message: sentence }
}

/** The refusals god mode offers, one per policy that can refuse, each with the error it would revert with. */
export const REFUSALS: ReadonlyArray<{ readonly policy: PolicyId; readonly error: string | null }> = [
  { policy: "trade", error: null },
  { policy: "trade", error: "NotTradable" },
  { policy: "trade", error: "WrongDirection" },
  { policy: "trade", error: "OverDailyCash" },
  { policy: "trade", error: "NoCashSide" },
  { policy: "trade", error: "PricesStale" },
  { policy: "tradeSize", error: "OverMaxCash" },
  { policy: "tradeSize", error: "TooSmall" },
  { policy: "fairPrice", error: "UnfairPrice" },
  { policy: "stockCap", error: "OverStockCap" },
  { policy: "cashReserve", error: "UnderCashReserve" },
  { policy: "rebalance", error: "Overshoots" },
  { policy: "rebalance", error: "NoProgress" },
  { policy: "stopLossFloor", error: "AboveFloor" },
  { policy: "slippageBudget", error: "OverSlippageBudget" },
  { policy: "unitLimits", error: "OverDailyUnits" },
  { policy: "tradesPerDay", error: null },
  { policy: "gasBudget", error: null }
]
