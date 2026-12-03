import type { Leg } from "@bluechip/domain/intents/Intent"
import type { Quote } from "@bluechip/domain/market/Market"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as Exit from "effect/Exit"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect, useState } from "react"
import { tradeRouteAtom } from "../atoms/market.ts"
import { planAtom } from "../atoms/plan.ts"
import { type FeeLine, feeLineOf, type RouteFee } from "../lib/feeWords.ts"

/** A trade as the router reads it: what goes in, what comes out, and how much goes in. */
export interface RouteInput {
  readonly tokenIn: Asset
  readonly tokenOut: Asset
  readonly amountIn: bigint
}

/** A quoted trade as the router reads it: a buy's USDC, a sale's shares. */
export const routeOfQuote = (quote: Quote): RouteInput =>
  quote.side === "buy" ?
    { tokenIn: "USDC", tokenOut: quote.symbol, amountIn: quote.usdc } :
    { tokenIn: quote.symbol, tokenOut: "USDC", amountIn: quote.shares }

/** An intent's trade as the router reads it: a buy's USDC, a sale's or a switch's shares. */
export const routeOfLeg = (leg: Leg): RouteInput => ({
  tokenIn: leg.side === "buy" ? "USDC" : leg.symbol,
  tokenOut: leg.side === "buy" ? leg.symbol : leg.side === "switch" ? leg.to : "USDC",
  amountIn: "usdc" in leg.amount ? leg.amount.usdc : leg.amount.shares
})

/**
 * bluechip's fee on a trade before Face ID: the server routes it as it would send it now (`POST /trades/route`) and
 * says what its fee takes. While it routes the line shimmers; if it can't, the line gives the plan's rate alone.
 * `null` with no trade. `version` asks again for the same trade (a quote renewed).
 */
export function useTradeFee(trade: RouteInput | null, version = ""): FeeLine | null {
  const route = useAtomSet(tradeRouteAtom, { mode: "promiseExit" })
  const plan = useAtomValue(planAtom)
  const [routed, setRouted] = useState<{ readonly key: string; readonly fee: RouteFee | "failed" } | null>(null)
  const key = trade === null ? "" : `${trade.tokenIn} ${trade.tokenOut} ${trade.amountIn} ${version}`

  useEffect(() => {
    if (key === "") return
    const [tokenIn, tokenOut, amountIn] = key.split(" ") as [Asset, Asset, string]
    let current = true
    void route({ payload: { tokenIn, tokenOut, amountIn: BigInt(amountIn) } }).then((exit) => {
      if (!current) return
      setRouted({ key, fee: Exit.isSuccess(exit) && exit.value.fee !== null ? exit.value.fee : "failed" })
    })
    return () => {
      current = false
    }
  }, [route, key])

  if (trade === null) return null
  const bps = AsyncResult.isSuccess(plan) ? plan.value.entitlements["trading.feeBps"] : undefined
  return feeLineOf(routed?.key === key ? routed.fee : "loading", typeof bps === "number" ? bps : null)
}

/**
 * bluechip's fee before a plan of several trades is prepared: the plan's rate alone, since what it takes is known once
 * the operation is built (one fee, on its larger side). `null` until the plan is read.
 */
export function usePlanFeeRate(): FeeLine | null {
  const plan = useAtomValue(planAtom)
  const bps = AsyncResult.isSuccess(plan) ? plan.value.entitlements["trading.feeBps"] : undefined
  return feeLineOf("failed", typeof bps === "number" ? bps : null)
}
