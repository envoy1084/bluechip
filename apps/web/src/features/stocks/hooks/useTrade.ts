import type { RequestId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Shares, Usdc } from "@bluechip/domain/market/Units"
import type { Trade, TradeRequest } from "@bluechip/domain/trading/Trade"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { track } from "../../../lib/analytics.ts"
import { liveTradesAtom } from "../../../lib/api/events.ts"
import { tradeConfirmProblem, tradeProblem } from "../../../lib/tradeProblem.ts"
import { confirmTradeAtom, prepareTradeAtom } from "../atoms/trading.ts"

type TradeFlow =
  | { readonly status: "idle" }
  | { readonly status: "preparing" }
  | { readonly status: "signing" }
  | { readonly status: "signed"; readonly trade: Trade }
  | { readonly status: "sent"; readonly trade: Trade }
  | { readonly status: "failed"; readonly message: string }

const SEAL_MS = 900

/**
 * Buying or selling with Face ID: the server prepares the trade (and checks its price), the passkey signs it, the
 * server sends it; its status then follows the live `TradeUpdated` events. A failure after Face ID with no answer
 * says the outcome isn't known yet, never that nothing was bought.
 */
export function useTrade(symbol: StockSymbol) {
  const prepare = useAtomSet(prepareTradeAtom, { mode: "promise" })
  const confirm = useAtomSet(confirmTradeAtom, { mode: "promise" })
  const live = useAtomValue(liveTradesAtom)
  const [flow, setFlow] = useState<TradeFlow>({ status: "idle" })

  const start = async (side: "buy" | "sell", amount: { readonly usdc: Usdc } | { readonly shares: Shares }) => {
    setFlow({ status: "preparing" })
    let request: TradeRequest
    try {
      request = await prepare({ payload: { requestId: crypto.randomUUID() as RequestId, symbol, side, amount } })
    } catch (error) {
      return setFlow({ status: "failed", message: tradeProblem(error, side) })
    }

    setFlow({ status: "signing" })
    try {
      const trade = await confirm({ id: request.id, options: request.options })
      // The button holds its seal a beat before the trade's own status takes over the box.
      setFlow({ status: "signed", trade })
      await new Promise((resolve) => setTimeout(resolve, SEAL_MS))
      setFlow((current) => current.status === "signed" ? { status: "sent", trade } : current)
    } catch (error) {
      const problem = tradeConfirmProblem(error, side)
      if (problem.outcome === "unknown") track({ _tag: "confirm_outcome_unknown", flow: "trade" })
      setFlow({ status: "failed", message: problem.text })
    }
  }

  const current = flow.status === "sent" || flow.status === "signed"
    ? { ...flow, trade: live.get(flow.trade.id) ?? flow.trade }
    : flow
  return { flow: current, start, reset: () => setFlow({ status: "idle" }) }
}
