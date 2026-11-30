// What your trade's route preview says before Face ID: the way it goes to market, why, and the gas it costs. A trade
// you sign (yours, or an agent's you approve) is an owner operation: bluechip pays its gas whatever your gas setting,
// which decides only for agents' trades (`OwnerOperations.submit`).
import type { Quote } from "@bluechip/domain/market/Market"
import { Shares, valueOf } from "@bluechip/domain/market/Units"
import type { RoutePlan } from "@bluechip/domain/trading/Route"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"
import { PAYER_WORDS } from "./gasWords.ts"
import { CHOICE_WORDS, routeText } from "./routeWords.ts"

interface RoutePreview {
  /** "Through WETH". */
  readonly route: string
  /** "It brought the most after gas." */
  readonly why: string
  /** "About $0.04, paid by bluechip". */
  readonly gas: string
}

// Under a cent reads as "Under $0.01", not "About $0.00".
const costText = (usdc: bigint) => usdc < BigInt(10_000) ? "Under $0.01" : `About ${formatMoney(usdcDollars(usdc))}`

/**
 * The preview of `plan` for the quoted trade: the chosen route's gas is in what the trade brings (shares for a buy),
 * so a buy's is valued at the quote's price.
 */
export const routePreview = (
  plan: Pick<RoutePlan, "candidates" | "chosen" | "choice" | "route">,
  quote: Pick<Quote, "side" | "price">
): RoutePreview => {
  const gasCost = plan.candidates[plan.chosen]?.gasCost ?? BigInt(0)
  const usdc = quote.side === "buy" ? valueOf(Shares.make(gasCost), quote.price) : gasCost

  return {
    route: routeText(plan.route),
    why: CHOICE_WORDS[plan.choice],
    gas: `${costText(usdc)}, ${PAYER_WORDS.sponsored}`
  }
}
