import type { Intent } from "@bluechip/domain/intents/Intent"
import type { Quote } from "@bluechip/domain/market/Market"
import type { RoutePlan } from "@bluechip/domain/trading/Route"
import { useAtomSet } from "@effect/atom-react/Hooks"
import * as Exit from "effect/Exit"
import { useEffect, useState } from "react"
import { tradeRouteAtom } from "../atoms/assistant.ts"

type RouteState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly plan: RoutePlan }
  | { readonly status: "failed" }

/**
 * The route your prepared trade would go with now (`POST /trades/route`), for its card before Face ID: USDC into the
 * stock for a buy, its shares into USDC for a sale, or into the other stock for a switch. Nothing is sent.
 */
export function useApprovalRoute(intent: Pick<Intent, "leg">, quote: Pick<Quote, "usdc" | "shares">) {
  const requestRoute = useAtomSet(tradeRouteAtom, { mode: "promiseExit" })
  const [state, setState] = useState<RouteState>({ status: "loading" })
  const { leg } = intent
  const { usdc, shares } = quote

  useEffect(() => {
    let current = true
    const payload = leg.side === "buy" ?
      { tokenIn: "USDC" as const, tokenOut: leg.symbol, amountIn: usdc } :
      { tokenIn: leg.symbol, tokenOut: leg.side === "switch" ? leg.to : "USDC" as const, amountIn: shares }
    void requestRoute({ payload }).then((exit) => {
      if (current) setState(Exit.isSuccess(exit) ? { status: "ready", plan: exit.value } : { status: "failed" })
    })
    return () => {
      current = false
    }
  }, [requestRoute, leg, usdc, shares])

  return state
}
