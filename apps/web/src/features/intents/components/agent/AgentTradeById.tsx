import type { IntentId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { intentAtom } from "../../atoms/intents.ts"
import { ActivityRow } from "./ActivityRow.tsx"

/**
 * One of an agent's trades by its id, as its history lists it: where it stands, what its rules decided, its fill and
 * route, and what you can do about it. A row of its size while it loads.
 */
export function AgentTradeById(
  { intentId, nameOf }: Readonly<{ intentId: IntentId; nameOf: (symbol: StockSymbol) => string }>
) {
  const intent = useAtomValue(intentAtom(intentId))
  const refresh = useAtomRefresh(intentAtom(intentId))

  if (AsyncResult.isSuccess(intent)) return <ActivityRow intent={intent.value} plannedWith={[]} nameOf={nameOf} />
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5 border-b border-g-100 px-5 py-4 last:border-b-0">
      {AsyncResult.isInitial(intent) ?
        (
          <>
            <SkeletonBlock aria-busy className="h-7 w-14 rounded-[8px]" />
            <span className="grid gap-1.5">
              <SkeletonBlock className="h-4 w-2/5" />
              <SkeletonBlock className="h-3.5 w-3/5" />
            </span>
          </>
        ) :
        <LoadProblem what="this trade" onRetry={refresh} size="sm" className="col-span-2" />}
    </li>
  )
}
