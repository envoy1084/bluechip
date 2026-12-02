import type { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ReactNode, useRef, useState } from "react"
import { agentsAtom } from "../../../atoms/agents.ts"
import { intentAtom, tradeAtom } from "../../../atoms/intents.ts"
import { useStockLookup } from "../../../hooks/useStockLookup.ts"
import { ActivityDetails } from "./ActivityDetails.tsx"
import { ActivityEntry } from "./ActivityEntry.tsx"
import { UnsentEntry } from "./UnsentEntry.tsx"

type TradeItem = Extract<ActivityItem, { _tag: "Trade" }>

/** A row of its size while it loads, or what didn't load with Try again. */
function Pending(
  { result, onRetry }: Readonly<{ result: AsyncResult.AsyncResult<unknown, unknown>; onRetry: () => void }>
) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5 border-b border-g-100 px-5 py-4 last:border-b-0">
      {AsyncResult.isInitial(result) ?
        (
          <>
            <SkeletonBlock aria-busy className="h-7 w-14 rounded-[8px]" />
            <span className="grid gap-1.5">
              <SkeletonBlock className="h-4 w-2/5" />
              <SkeletonBlock className="h-3.5 w-3/5" />
            </span>
          </>
        ) :
        <LoadProblem what="this trade" onRetry={onRetry} size="sm" className="col-span-2" />}
    </li>
  )
}

/** A trade that went out, as the activity page lists it, opening the same details. */
function SentEntry(
  { intentId, tradeId, agentName, routeOf }: Readonly<{
    intentId: IntentId
    tradeId: TradeId
    agentName: (id: Intent["agentId"] & {}) => string | undefined
    routeOf: (trade: TradeItem) => ReactNode
  }>
) {
  const trade = useAtomValue(tradeAtom(tradeId))
  const refresh = useAtomRefresh(tradeAtom(tradeId))
  const { names } = useStockLookup()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)

  if (!AsyncResult.isSuccess(trade)) return <Pending result={trade} onRetry={refresh} />

  const item: TradeItem = { _tag: "Trade", trade: trade.value, intentId }
  return (
    <>
      <ActivityEntry
        item={item}
        names={names}
        agentName={agentName}
        onOpen={(row) => {
          opener.current = row
          setOpen(true)
        }}
      />
      <ActivityDetails
        item={open ? item : undefined}
        names={names}
        opener={opener}
        routeOf={routeOf}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

/**
 * One trade by its intent's id, the way the activity page shows it: once it went out, its row opening its details
 * (receipt, route, transaction); before, why it waits or what blocked it, with what you can do about it (`actionOf`).
 */
export function IntentEntry(
  { intentId, nameOf, routeOf, actionOf }: Readonly<{
    intentId: IntentId
    nameOf: (symbol: StockSymbol) => string
    routeOf: (trade: TradeItem) => ReactNode
    actionOf: (intent: Intent) => ReactNode
  }>
) {
  const intent = useAtomValue(intentAtom(intentId))
  const refresh = useAtomRefresh(intentAtom(intentId))
  const agents = useAtomValue(agentsAtom)
  const [now] = useState(() => new Date())
  const agentName = (id: Intent["agentId"] & {}) =>
    AsyncResult.isSuccess(agents) ? agents.value.find((agent) => agent.id === id)?.name : undefined

  if (!AsyncResult.isSuccess(intent)) return <Pending result={intent} onRetry={refresh} />

  const loaded = intent.value
  if (loaded.tradeId !== null) {
    return <SentEntry intentId={loaded.id} tradeId={loaded.tradeId} agentName={agentName} routeOf={routeOf} />
  }
  return <UnsentEntry intent={loaded} nameOf={nameOf} agentName={agentName} now={now} action={actionOf(loaded)} />
}
