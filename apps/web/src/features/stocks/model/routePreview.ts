// What your trade's route preview says before Face ID: the way it goes to market, why, and the gas it costs with who
// pays it, from the planner's answer and your gas setting.
import { type GasMode, payerFor } from "@bluechip/domain/gas/Gas"
import type { Quote } from "@bluechip/domain/market/Market"
import { Shares, valueOf } from "@bluechip/domain/market/Units"
import type { RoutePlan } from "@bluechip/domain/trading/Route"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "../../../lib/amounts.ts"
import { PAYER_WORDS } from "../../../lib/gasWords.ts"
import { CHOICE_WORDS, routeText } from "../../../lib/routeWords.ts"

/** Your gas setting, as far as the preview needs it: the mode, and whether this month's sponsored gas has some left. */
export interface GasStanding {
  readonly mode: GasMode
  readonly sponsoredLeft: boolean
}

export interface RoutePreview {
  /** "Through WETH". */
  readonly route: string
  /** "It brought the most after gas." */
  readonly why: string
  /** "About $0.04, paid by bluechip"; who pays is left out while the gas setting isn't known. */
  readonly gas: string
  /** Whether the trade would wait: sponsored gas is spent and the setting doesn't pay from your cash. */
  readonly waits: boolean
}

// Under a cent reads as "Under $0.01", not "About $0.00".
const costText = (usdc: bigint) => usdc < BigInt(10_000) ? "Under $0.01" : `About ${formatMoney(usdcDollars(usdc))}`

/**
 * The preview of `plan` for the quoted trade: the chosen route's gas is in what the trade brings (shares for a buy),
 * so a buy's is valued at the quote's price.
 */
export const routePreview = (
  plan: Pick<RoutePlan, "candidates" | "chosen" | "choice" | "route">,
  quote: Pick<Quote, "side" | "price">,
  gas: GasStanding | null
): RoutePreview => {
  const gasCost = plan.candidates[plan.chosen]?.gasCost ?? BigInt(0)
  const usdc = quote.side === "buy" ? valueOf(Shares.make(gasCost), quote.price) : gasCost
  const cost = costText(usdc)
  const payer = gas === null
    ? null
    : payerFor("trade", gas.mode, { sponsoredLeft: gas.sponsoredLeft, usdcAllowed: true })

  return {
    route: routeText(plan.route),
    why: CHOICE_WORDS[plan.choice],
    gas: payer === null
      ? cost
      : payer === "wait"
      ? `${cost}, once sponsored gas is back`
      : `${cost}, ${PAYER_WORDS[payer]}`,
    waits: payer === "wait"
  }
}
