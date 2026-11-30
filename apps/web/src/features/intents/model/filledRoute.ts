// A filled trade's route, as `RouteBreakdown` says it: each venue's share, what arrived against the least it would
// take (in the token the route brought), the gas its receipt cost and who paid, and why that route.
import type { SentRoute } from "@bluechip/domain/trading/Route"
import type { Trade } from "@bluechip/domain/trading/Trade"
import type { RouteBreakdownReadyProps } from "@bluechip/ui/bluechip/route-breakdown"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { shareCount, usdcDollars } from "../../../lib/amounts.ts"
import { CHOICE_WORDS, routeVenues } from "../../../lib/routeWords.ts"

export type FilledRoute = Pick<
  RouteBreakdownReadyProps,
  "venues" | "arrived" | "minimum" | "gas" | "gasPaidBy" | "reason"
>

/** `sent`'s route for its filled `trade`; the gas is left out while its receipt isn't counted. */
export const filledRoute = (sent: SentRoute, trade: Pick<Trade, "shares" | "usdc">): FilledRoute => {
  const { choice, route } = sent.plan
  const inCash = route.tokenOut === "USDC"
  const amount = (units: bigint) => inCash ? formatMoney(usdcDollars(units)) : formatShareCount(shareCount(units))
  const gas = sent.gas === null ?
    {} :
    { gas: sent.gas.usd < 0.01 ? "Under $0.01" : formatMoney(sent.gas.usd), gasPaidBy: sent.gas.payer }

  return {
    venues: routeVenues(route),
    arrived: amount(inCash ? trade.usdc : trade.shares),
    minimum: amount(route.minOut),
    ...gas,
    reason: CHOICE_WORDS[choice]
  }
}
