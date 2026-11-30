import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import { Popover, PopoverContent, PopoverTrigger } from "@bluechip/ui/components/popover"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { routeVenues } from "../../../lib/routeWords.ts"
import { intentRouteAtom } from "../atoms/intents.ts"
import { IntentRoute } from "./IntentRoute.tsx"

/**
 * How a filled trade was routed, in a few words ("Filled through Aerodrome pool", "Filled across 2 venues"), opening
 * the whole breakdown (each venue's share, what arrived, the gas and why that route) for whoever wants it.
 */
export function RouteLink({ id, tradeId }: Readonly<{ id: IntentId; tradeId: TradeId }>) {
  const sent = useAtomValue(intentRouteAtom(id))
  // A line of its size while it's read, so the link beside it doesn't move; nothing for a trade with no route kept.
  if (AsyncResult.isInitial(sent)) return <SkeletonBlock aria-hidden className="h-3.5 w-40" />
  if (!AsyncResult.isSuccess(sent)) return null

  const venues = routeVenues(sent.value.plan.route)
  const words = venues.length === 1 ? `Filled through ${venues[0]!.name}` : `Filled across ${venues.length} venues`

  return (
    <Popover>
      <PopoverTrigger className="inline-flex cursor-pointer items-center gap-1 rounded-sm text-label-sm text-g-600 underline-offset-2 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue">
        {words}
        <Icon name="info" size={13} className="text-g-400" />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-[340px] p-0">
        <IntentRoute id={id} tradeId={tradeId} className="shadow-none" />
      </PopoverContent>
    </Popover>
  )
}
