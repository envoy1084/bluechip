import { type Agent, AgentRequest } from "@bluechip/domain/agents/Agent"
import { Conflict, InvalidSpec, LimitReached, Unavailable } from "@bluechip/domain/Errors"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { limitProblem } from "../../../lib/limitWords.ts"
import { dailyResetText } from "../../../lib/localTime.ts"
import { passkeyProblem } from "../../../lib/passkeyProblem.ts"
import { unavailableProblem } from "../../../lib/unavailableProblem.ts"
import { confirmAgentAtom } from "../atoms/agents.ts"

export type AgentSigning =
  | { readonly status: "idle" }
  | { readonly status: "preparing" }
  | { readonly status: "signing" }
  | { readonly status: "sent"; readonly agent: Agent }
  /** `limited`: the plan's limit refused it, which a form with a `LimitSlot` shows there instead of `message`. */
  | { readonly status: "failed"; readonly message: string; readonly limited: boolean }

/** Why a lock, change, renewal or removal didn't start, in words: nothing changed onchain in any of these. */
const problemOf = (error: unknown): string => {
  if (error instanceof InvalidSpec) return error.problems.map((problem) => problem.message).join(" ")
  if (error instanceof Conflict) {
    return error.reason === "upgradeWaitsForTomorrow" ?
      `It has traded today, so the move to the latest rules engine waits until ${dailyResetText(new Date())}.` :
      "This agent has another change on its way. Try again once it lands."
  }
  if (error instanceof Unavailable) return unavailableProblem(error)
  if (error instanceof LimitReached) return limitProblem(error)
  return passkeyProblem(error, "Nothing changed.").text
}

/**
 * Locking, changing, renewing or removing an agent with Face ID: `run` prepares it on the server (or, for a draft's removal,
 * does it at once), the passkey signs the owner operation, and the server sends it. The agent then moves on through
 * live `AgentChanged` events.
 */
export function useAgentSigning() {
  const confirm = useAtomSet(confirmAgentAtom, { mode: "promise" })
  const [signing, setSigning] = useState<AgentSigning>({ status: "idle" })

  const run = async (prepare: () => Promise<AgentRequest | Agent>): Promise<AgentSigning> => {
    const settle = (next: AgentSigning) => {
      setSigning(next)
      return next
    }

    setSigning({ status: "preparing" })
    try {
      const prepared = await prepare()
      if (!(prepared instanceof AgentRequest)) return settle({ status: "sent", agent: prepared })

      setSigning({ status: "signing" })
      return settle({ status: "sent", agent: await confirm({ id: prepared.id, options: prepared.options }) })
    } catch (error) {
      return settle({ status: "failed", message: problemOf(error), limited: error instanceof LimitReached })
    }
  }

  // For a `PasskeyButton`, which shows done or "try again" from a promise: the agent once sent, or the reason.
  const sign = async (prepare: () => Promise<AgentRequest | Agent>): Promise<Agent> => {
    const done = await run(prepare)
    if (done.status === "sent") return done.agent
    throw new Error(done.status === "failed" ? done.message : "The request didn't finish.")
  }

  return { signing, run, sign, reset: () => setSigning({ status: "idle" }) }
}
