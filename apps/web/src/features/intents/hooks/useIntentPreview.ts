import type { AgentId } from "@bluechip/domain/Ids"
import type { Decision } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as Option from "effect/Option"
import { useEffect, useState } from "react"
import { previewIntentAtom } from "../atoms/intents.ts"
import { intentProblem } from "../model/intentText.ts"

type PreviewState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly decision: Decision }
  | { readonly status: "failed"; readonly message: string }

const SETTLE_MS = 400

/**
 * What the agent's rules would decide for a trade (USDC to spend on a buy, shares to sell), asked once the amount
 * stays the same for a moment.
 */
export function useIntentPreview(
  agentId: AgentId,
  symbol: StockSymbol | null,
  side: "buy" | "sell",
  amount: bigint | null
): PreviewState {
  const preview = useAtomSet(previewIntentAtom, { mode: "promiseExit" })
  const [state, setState] = useState<PreviewState>({ status: "idle" })

  const question = symbol === null || amount === null ? "" : `${agentId} ${symbol} ${side} ${amount}`
  const [settled] = useDebouncedValue(question, { wait: SETTLE_MS })

  useEffect(() => {
    setState(question === "" ? { status: "idle" } : { status: "loading" })
  }, [question])

  useEffect(() => {
    if (question === "" || settled !== question || symbol === null || amount === null) return
    let current = true
    const leg = { symbol, side, amount: side === "buy" ? { usdc: Usdc.make(amount) } : { shares: Shares.make(amount) } }
    void preview({ payload: { agentId, leg } }).then((exit) => {
      if (!current) return
      setState(
        Exit.isSuccess(exit) ?
          { status: "ready", decision: exit.value } :
          { status: "failed", message: intentProblem(Option.getOrUndefined(Cause.findErrorOption(exit.cause)), side) }
      )
    })
    return () => {
      current = false
    }
  }, [preview, question, settled, agentId, symbol, side, amount])

  return state
}
