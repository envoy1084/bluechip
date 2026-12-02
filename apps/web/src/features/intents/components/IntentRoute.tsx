import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { tradeAtom } from "../../../atoms/intents.ts"
import { intentRouteAtom } from "../atoms/intents.ts"
import { filledRoute } from "../model/filledRoute.ts"

/**
 * How a filled trade went to market: each venue's share, what arrived against the least it would take, the gas and who
 * paid, and why that route. It shimmers while read, and says so, with Try again, when it can't be.
 */
export function IntentRoute(
  { id, tradeId, className }: Readonly<{ id: IntentId; tradeId: TradeId; className?: string }>
) {
  const sent = useAtomValue(intentRouteAtom(id))
  const trade = useAtomValue(tradeAtom(tradeId))
  const refreshRoute = useAtomRefresh(intentRouteAtom(id))
  const refreshTrade = useAtomRefresh(tradeAtom(tradeId))
  const rest = className === undefined ? {} : { className }

  if (AsyncResult.isSuccess(sent) && AsyncResult.isSuccess(trade)) {
    return <RouteBreakdown {...filledRoute(sent.value, trade.value)} {...rest} />
  }
  if (AsyncResult.isFailure(sent) || AsyncResult.isFailure(trade)) {
    return (
      <RouteBreakdown
        state="error"
        onRetry={() => {
          refreshRoute()
          refreshTrade()
        }}
        {...rest}
      />
    )
  }
  return <RouteBreakdown state="loading" {...rest} />
}
