// A filled trade's route, as `RouteBreakdown` says it: each venue's share, what arrived (in the token the route
// brought), the gas its receipt cost and who paid, and what bluechip's fee took.
import type { SentRoute } from "@bluechip/domain/trading/Route"
import type { Trade } from "@bluechip/domain/trading/Trade"
import type { RouteBreakdownReadyProps } from "@bluechip/ui/bluechip/route-breakdown"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { shareCount, usdcDollars } from "../../../lib/amounts.ts"
import { feeText } from "../../../lib/feeWords.ts"
import { routeVenues } from "../../../lib/routeWords.ts"

type FilledRoute = Pick<
  RouteBreakdownReadyProps,
  "venues" | "arrived" | "gas" | "gasPaidBy" | "fee"
>

/**
 * `sent`'s route for its filled `trade`; the gas is left out while its receipt isn't counted, and bluechip's fee when
 * the trade paid none (the other side of a plan paid it, or there was no fee).
 */
export const filledRoute = (sent: SentRoute, trade: Pick<Trade, "shares" | "usdc">): FilledRoute => {
  const { route } = sent.plan
  const inCash = route.tokenOut === "USDC"
  const amount = (units: bigint) => inCash ? formatMoney(usdcDollars(units)) : formatShareCount(shareCount(units))
  const gas = sent.gas === null ?
    {} :
    { gas: sent.gas.usd < 0.01 ? "Under $0.01" : formatMoney(sent.gas.usd), gasPaidBy: sent.gas.payer }

  return {
    venues: routeVenues(route),
    arrived: amount(inCash ? trade.usdc : trade.shares),
    ...gas,
    ...(sent.plan.fee === null || sent.plan.fee.usdc === BigInt(0) ? {} : { fee: feeText(sent.plan.fee) })
  }
}
