import { type Agent, MAX_AGENTS_UPGRADED } from "@bluechip/domain/agents/Agent"
import { Conflict, Unavailable } from "@bluechip/domain/Errors"
import { type AgentId, RequestId } from "@bluechip/domain/Ids"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { type Landing, SignedChangeDialog } from "../../../../components/SignedChangeDialog.tsx"
import { passkeyProblem } from "../../../../lib/passkeyProblem.ts"
import { unavailableProblem } from "../../../../lib/unavailableProblem.ts"
import { upgradeAllAgentsAtom } from "../../atoms/agents.ts"

/** Agents an update moves: active, on contracts older than the latest. */
const behind = (agent: Agent) => agent.status === "active" && agent.upgrade !== null

// Through once none of the sent agents is updating and each is on the latest contracts; one back on the old ones means
// Base refused it.
const landingOf = (sent: ReadonlyArray<AgentId> | undefined, agents: ReadonlyArray<Agent>): Landing | undefined => {
  if (sent === undefined) return undefined
  const moving = agents.filter((agent) => sent.includes(agent.id))
  if (moving.some((agent) => agent.status === "updating")) return "pending"
  return moving.some((agent) => agent.upgrade !== null) ? "failed" : "landed"
}

/**
 * The notice that a newer rules engine is out, over the agents it would move: one Face ID moves them all (up to
 * `MAX_AGENTS_UPGRADED` at a time), each keeping its rules and what it spent today.
 */
export function UpgradeAgents({ agents }: Readonly<{ agents: ReadonlyArray<Agent> }>) {
  const upgradeAll = useAtomSet(upgradeAllAgentsAtom, { mode: "promise" })
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState<ReadonlyArray<AgentId> | undefined>(undefined)
  const [asked, setAsked] = useState(0)

  const count = agents.filter(behind).length
  if (count === 0 && !open) return null

  const send = async () => {
    try {
      const moved = await upgradeAll(RequestId.make(crypto.randomUUID()))
      setSent(moved.map((agent) => agent.id))
    } catch (error) {
      throw new Error(
        error instanceof Unavailable ?
          unavailableProblem(error) :
          error instanceof Conflict ?
          "An agent has another change on its way. Try again once it lands." :
          passkeyProblem(error, "Nothing changed.").text,
        { cause: error }
      )
    }
  }

  const moving = Math.min(asked, MAX_AGENTS_UPGRADED)
  return (
    <Alert className="mb-4">
      <AlertTitle>A newer rules engine is available</AlertTitle>
      <AlertDescription>
        {count === 1 ? "One agent runs" : `${count} agents run`}{" "}
        on the earlier one. Updating keeps every rule as it is and what each agent spent today.
      </AlertDescription>
      <AlertAction>
        <Button
          size="sm"
          onClick={() => {
            setSent(undefined)
            setAsked(count)
            setOpen(true)
          }}
        >
          Update
        </Button>
      </AlertAction>
      <SignedChangeDialog
        open={open}
        onClose={() => setOpen(false)}
        send={send}
        landing={landingOf(sent, agents)}
        words={{
          keep: "Not now",
          title: moving === 1 ? "Update your agent?" : `Update ${moving} agents?`,
          description: `One Face ID moves ${
            moving === 1 ? "it" : "them"
          } to the latest rules engine on Base. Every rule stays as it is, and what ${
            moving === 1 ? "it" : "each"
          } spent today still counts.${
            asked > MAX_AGENTS_UPGRADED ? ` The other ${asked - MAX_AGENTS_UPGRADED} follow with the next Face ID.` : ""
          }`,
          action: "Update with Face ID",
          pending: moving === 1 ? "Updating your agent" : "Updating your agents",
          done: moving === 1 ? "Your agent is up to date" : "Your agents are up to date",
          doneDescription: "They trade on the latest rules engine from now on.",
          failed: moving === 1 ? "Your agent wasn't updated" : "Your agents weren't updated"
        }}
      />
    </Alert>
  )
}
