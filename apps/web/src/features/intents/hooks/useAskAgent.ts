import { LimitReached } from "@bluechip/domain/Errors"
import type { AgentId, RequestId } from "@bluechip/domain/Ids"
import { type Intent, IntentRequest } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { createIntentAtom } from "../atoms/intents.ts"
import { intentProblem } from "../model/intentText.ts"

type Asking =
  | { readonly status: "idle" }
  | { readonly status: "asking" }
  | { readonly status: "asked"; readonly intent: Intent }
  /** `limited`: the plan's limit refused it, which its notice says instead of `message`. */
  | { readonly status: "failed"; readonly message: string; readonly limited: boolean }

/** Asking an agent for one trade: its rules decide it in the background, and the intent comes back to follow. */
export function useAskAgent(agentId: AgentId) {
  const create = useAtomSet(createIntentAtom, { mode: "promise" })
  const [asking, setAsking] = useState<Asking>({ status: "idle" })

  const ask = async (symbol: StockSymbol, side: "buy" | "sell", amount: bigint) => {
    setAsking({ status: "asking" })
    try {
      const asked = await create({
        payload: {
          requestId: crypto.randomUUID() as RequestId,
          agentId,
          leg: { symbol, side, amount: side === "buy" ? { usdc: Usdc.make(amount) } : { shares: Shares.make(amount) } }
        }
      })
      setAsking({ status: "asked", intent: asked instanceof IntentRequest ? asked.intent : asked })
    } catch (error) {
      setAsking({ status: "failed", message: intentProblem(error, side), limited: error instanceof LimitReached })
    }
  }

  return { asking, ask, reset: () => setAsking({ status: "idle" }) }
}
