import type { Automation } from "@bluechip/domain/automations/Automation"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { removeAutomationAtom, setAutomationStatusAtom } from "../atoms/automations.ts"
import { saveProblem } from "../model/automationText.ts"

/** Pause, Resume and Delete for one automation, with whether one is under way and why the last one failed. */
export function useAutomationActions(automation: Pick<Automation, "id">) {
  const setStatus = useAtomSet(setAutomationStatusAtom(automation.id), { mode: "promise" })
  const remove = useAtomSet(removeAutomationAtom(automation.id), { mode: "promise" })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const act = async (change: () => Promise<unknown>) => {
    setBusy(true)
    setProblem(null)
    try {
      await change()
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    busy,
    problem,
    setStatus: (next: "active" | "paused") => act(() => setStatus(next)),
    remove: (then: () => Promise<unknown>) =>
      act(async () => {
        await remove()
        await then()
      })
  }
}
