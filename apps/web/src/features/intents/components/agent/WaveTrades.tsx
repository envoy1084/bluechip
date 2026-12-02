import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { useLatestIntents } from "../../hooks/useLatestIntent.ts"
import { SentTrades } from "../approvals/SentTrades.tsx"
import { AgentTradeProgress } from "./AgentTradeProgress.tsx"

// The statuses an agent's trades in one transaction pass through together: checked, sent, then filled or not.
const TOGETHER: ReadonlySet<Intent["status"]> = new Set([
  "proposed",
  "deciding",
  "sending",
  "confirming",
  "filled",
  "failed"
])

/**
 * An agent's trades that go out in one transaction (a rebalance's step), in one card: one outcome while they move
 * together, from the rules' check to filled; each its own, one under another, once one needs you, is stopped or waits.
 */
export function WaveTrades(
  { trades, nameOf }: Readonly<{ trades: ReadonlyArray<Intent>; nameOf: (symbol: StockSymbol) => string }>
) {
  const latest = useLatestIntents(trades)
  if (latest.every((intent) => TOGETHER.has(intent.status))) return <SentTrades trades={latest} />

  return (
    <div className="grid gap-4 divide-y divide-g-100 [&>*:not(:first-child)]:pt-4">
      {latest.map((intent) => <AgentTradeProgress key={intent.id} intent={intent} nameOf={nameOf} />)}
    </div>
  )
}

/**
 * A trade card's body in chat: an agent's trades of one transaction together (`wave`), else the one trade, with the
 * others one Face ID sent with it (`plan`).
 */
export function ChatTrade(
  { intent, plan, wave, nameOf }: Readonly<{
    intent: Intent
    plan?: ReadonlyArray<Intent> | undefined
    wave?: ReadonlyArray<Intent> | undefined
    nameOf: (symbol: StockSymbol) => string
  }>
) {
  if (wave !== undefined && wave.length > 0) return <WaveTrades trades={[intent, ...wave]} nameOf={nameOf} />
  return <AgentTradeProgress intent={intent} plan={plan} nameOf={nameOf} />
}
