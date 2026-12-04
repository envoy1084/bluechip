import { RequestId } from "@bluechip/domain/Ids"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { showNameOnBaseAtom } from "../atoms/names.ts"
import { type PasskeyProblem, passkeyProblem } from "../lib/passkeyProblem.ts"

/**
 * Shows your name on Base with one Face ID: `show` answers whether it was sent, and `problem` says why not (a
 * cancelled Face ID quietly).
 */
export function useShowNameOnBase() {
  const send = useAtomSet(showNameOnBaseAtom, { mode: "promise" })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<PasskeyProblem | undefined>(undefined)

  const show = async (): Promise<boolean> => {
    setBusy(true)
    setProblem(undefined)
    return send(RequestId.make(crypto.randomUUID()))
      .then(() => true, (error: unknown) => {
        setProblem(passkeyProblem(error))
        return false
      })
      .finally(() => setBusy(false))
  }

  return { show, busy, problem }
}
