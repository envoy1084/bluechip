/**
 * Intents in words, for cards, activity and the assistant: what the trade is, and what the pipeline decided.
 *
 * @since 0.0.0
 */
import type { StockSymbol } from "../market/Market.ts"
import { entitlementOf } from "../plans/Entitlements.ts"
import { policyOf } from "../policies/Catalog.ts"
import { formatDollars, formatShareCount } from "../policies/Format.ts"
import type { Decision, Leg, WaitReason } from "./Intent.ts"

const centsFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

/**
 * The trade: "Buy $50 of NVIDIA", "Sell 0.5 shares of Apple", "Switch 2 shares of Apple to NVIDIA".
 *
 * **Example** (A buy)
 *
 * ```ts import.meta.vitest
 * import { describeLeg } from "@bluechip/domain/intents/Describe"
 *
 * describeLeg({ symbol: "NVDA", side: "buy", amount: { usdc: 50_000_000n } } as never, () => "NVIDIA") // => "Buy $50.00 of NVIDIA"
 * ```
 *
 * @stability unstable
 * @category formatting
 * @since 0.0.0
 */
export const describeLeg = (leg: Leg, name: (symbol: StockSymbol) => string): string => {
  if (leg.side === "switch") {
    return `Switch ${formatShareCount(Number(leg.amount.shares) / 100_000_000)} of ${name(leg.symbol)} to ${
      name(leg.to)
    }`
  }
  const verb = leg.side === "buy" ? "Buy" : "Sell"
  if ("usdc" in leg.amount) {
    return `${verb} ${centsFormat.format(Number(leg.amount.usdc) / 1_000_000)} of ${name(leg.symbol)}`
  }
  const shares = Number(leg.amount.shares) / 100_000_000
  return `${verb} ${formatShareCount(shares)} of ${name(leg.symbol)}`
}

/**
 * What the pipeline decided, as a sentence.
 *
 * **Example** (An agent's trade within its rules)
 *
 * ```ts import.meta.vitest
 * import { describeDecision } from "@bluechip/domain/intents/Describe"
 *
 * describeDecision({ _tag: "Passes", callGasLimit: 300_000n }) // => "Within its rules, so it sends it itself."
 * ```
 *
 * @stability unstable
 * @category formatting
 * @since 0.0.0
 */
export const describeDecision = (decision: Decision): string => {
  switch (decision._tag) {
    case "Passes":
      return "Within its rules, so it sends it itself."
    case "OverLargestTrade":
      return `Over its ${formatDollars(decision.maxPerTrade)} limit, so it needs your approval.`
    case "Ask":
      return decision.because === "owner" ?
        "It's your own trade, so it waits for your Face ID." :
        decision.because === "automation" ?
        "Its automation asks you before it trades." :
        "Held for your approval: this chat read text from outside bluechip, which could have asked for it."
    case "Refused":
      return `Blocked by ${policyOf(decision.policy).title}. ${decision.message}`
    case "Wait": {
      const reasons: Readonly<Record<WaitReason, string>> = {
        pricesPaused: "markets are closed and this agent waits for them to open",
        pricesStale: "Chainlink's price is too old to trade on",
        noGas: "your account needs a little ETH for gas",
        gasPrice: "gas costs more right now than this agent's daily gas budget allows",
        gasSpent: "this agent has used today's gas budget",
        dayEnding: "the UTC day is about to end",
        unavailable: "Base isn't answering",
        cash: "the money it needs is promised to another trade still on its way",
        shares: "the shares it sells are promised to another trade still on its way",
        sponsoredGas: "this month's sponsored gas is spent and your gas setting doesn't pay from your cash"
      }
      return `Waiting: ${reasons[decision.reason]}.`
    }
    case "Limited":
      return `Not sent: your plan's limit for ${entitlementOf(decision.key).noun} is reached.`
    case "Switched":
      return `Not sent: bluechip has paused trading (${decision.reason}).`
  }
}
