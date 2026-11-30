import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { RoutePlan } from "@bluechip/domain/trading/Route"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import * as Exit from "effect/Exit"
import { useEffect, useState } from "react"
import type { TradeSide } from "../../../lib/tradeAmount.ts"
import { tradeRouteAtom } from "../atoms/trading.ts"

type RouteState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly plan: RoutePlan }
  | { readonly status: "failed" }

// As long as the quote waits, so both answer the same question.
const SETTLE_MS = 400

/**
 * The route your trade would go with now (`POST /trades/route`), asked once the amount stays the same for a moment:
 * USDC into the stock for a buy, the stock's shares into USDC for a sell. Nothing is sent.
 */
export function useRoutePreview(symbol: StockSymbol, side: TradeSide, amount: bigint | null): RouteState {
  const requestRoute = useAtomSet(tradeRouteAtom, { mode: "promiseExit" })
  const [state, setState] = useState<RouteState>({ status: "idle" })

  const question = amount !== null && amount > BigInt(0) ? `${symbol} ${side} ${amount}` : ""
  const [settled] = useDebouncedValue(question, { wait: SETTLE_MS })

  useEffect(() => {
    setState(question === "" ? { status: "idle" } : { status: "loading" })
  }, [question])

  useEffect(() => {
    if (question === "" || settled !== question || amount === null) return
    let current = true
    const payload = side === "buy" ?
      { tokenIn: "USDC" as const, tokenOut: symbol, amountIn: amount } :
      { tokenIn: symbol, tokenOut: "USDC" as const, amountIn: amount }
    void requestRoute({ payload }).then((exit) => {
      if (!current) return
      setState(Exit.isSuccess(exit) ? { status: "ready", plan: exit.value } : { status: "failed" })
    })
    return () => {
      current = false
    }
  }, [requestRoute, question, settled, symbol, side, amount])

  return state
}
