import { Conflict, NotFound } from "@bluechip/domain/Errors"
import type { RequestId } from "@bluechip/domain/Ids"
import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { toast } from "@bluechip/ui/components/toast"
import { useAtomSet } from "@effect/atom-react/Hooks"
import * as Result from "effect/Result"
import { useState } from "react"
import { useStockLookup } from "../../../hooks/useStockLookup.ts"
import { track } from "../../../lib/analytics.ts"
import { tradeConfirmProblem } from "../../../lib/tradeProblem.ts"
import { approveIntentAtom, confirmApprovalAtom, declineIntentsAtom } from "../atoms/intents.ts"
import { intentProblem, stillWaitingText } from "../model/intentText.ts"
import { useLatestIntent } from "./useLatestIntent.ts"

type ApprovalFlow =
  | { readonly status: "idle" }
  | { readonly status: "preparing" }
  | { readonly status: "signing" }
  | { readonly status: "declining" }
  | { readonly status: "approved"; readonly intent: Intent }
  | { readonly status: "declined"; readonly intent: Intent }
  | { readonly status: "cancelled"; readonly message: string }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "unknown"; readonly message: string }

/** How pressing Approve or Decline ended. */
export type ApprovalEnd = ApprovalFlow["status"]

/**
 * Approving an agent's trade with Face ID (the server prepares it with the trades of its plan that go `together`, the
 * passkey signs them, the server sends them) or declining them. Once approved, `intent` follows the live
 * `IntentChanged` events until it fills or fails. A Face ID you close is `cancelled`, a quiet note: nothing was sent.
 * No answer after Face ID is `unknown`: it may have been sent. Declining several that don't all go says which still
 * wait. `approve` and `decline` resolve with how they ended.
 */
export function useApproveIntent(intent: Intent, together: ReadonlyArray<Intent> = []) {
  const approveIntent = useAtomSet(approveIntentAtom(intent.id), { mode: "promise" })
  const confirm = useAtomSet(confirmApprovalAtom(intent.id), { mode: "promise" })
  const declineIntents = useAtomSet(declineIntentsAtom(intent.id), { mode: "promise" })
  const { nameOf } = useStockLookup()
  const [flow, setFlow] = useState<ApprovalFlow>({ status: "idle" })
  const latest = useLatestIntent(flow.status === "approved" || flow.status === "declined" ? flow.intent : intent)
  const side = intent.leg.side

  const end = (next: ApprovalFlow): ApprovalEnd => {
    setFlow(next)
    return next.status
  }

  const approve = async (): Promise<ApprovalEnd> => {
    setFlow({ status: "preparing" })
    let request: Awaited<ReturnType<typeof approveIntent>>
    try {
      request = await approveIntent(crypto.randomUUID() as RequestId)
    } catch (error) {
      return end({ status: "failed", message: intentProblem(error, side) })
    }

    setFlow({ status: "signing" })
    try {
      return end({ status: "approved", intent: await confirm({ id: request.id, options: request.options }) })
    } catch (error) {
      // Closing Face ID is a choice, not a failure: the approval waits as it was, until its own deadline.
      const problem = tradeConfirmProblem(error, side)
      if (problem.outcome === "unknown") track({ _tag: "confirm_outcome_unknown", flow: "approval" })
      return end({ status: problem.outcome, message: problem.text })
    }
  }

  const decline = async (): Promise<ApprovalEnd> => {
    setFlow({ status: "declining" })
    const trades = [intent, ...together]
    let results: Awaited<ReturnType<typeof declineIntents>>
    try {
      results = await declineIntents(trades.map((trade) => trade.id))
    } catch (error) {
      return end({ status: "failed", message: intentProblem(error, side) })
    }

    // A trade that moved on (sent, expired, gone) no longer waits; any other failure leaves it waiting.
    const waiting = trades.filter((_, index) => {
      const result = results[index]
      return result !== undefined && Result.isFailure(result) &&
        !(result.failure instanceof Conflict) && !(result.failure instanceof NotFound)
    })
    const declined = results.find(Result.isSuccess)
    const refused = results.find(Result.isFailure)

    if (waiting.length === 0 && declined !== undefined) return end({ status: "declined", intent: declined.success })
    if ((waiting.length === 0 || trades.length === 1) && refused !== undefined) {
      return end({ status: "failed", message: intentProblem(refused.failure, side) })
    }

    const message = stillWaitingText(waiting.map((trade) => describeLeg(trade.leg, nameOf)))
    // The approvals were read again: a card whose own trade was declined leaves, so the toast says what still waits.
    if (!waiting.includes(intent)) toast.warning(message)
    return end({ status: "failed", message })
  }

  return { flow, intent: latest, approve, decline }
}
