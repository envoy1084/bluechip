import type { Agent } from "@bluechip/domain/agents/Agent"
import { Conflict, Unavailable } from "@bluechip/domain/Errors"
import { type AgentId, RequestId } from "@bluechip/domain/Ids"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow } from "@bluechip/ui/layout/settings-section"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { agentsAtom } from "../../../atoms/agents.ts"
import { type Landing, SignedChangeDialog } from "../../../components/SignedChangeDialog.tsx"
import { passkeyProblem } from "../../../lib/passkeyProblem.ts"
import { unavailableProblem } from "../../../lib/unavailableProblem.ts"
import { foreignSessionsAtom, removeAllAgentsAtom } from "../atoms/settings.ts"
import { removalAsk, removalRowText } from "../model/removalText.ts"

/** Agents with a session in force, which a removal revokes. */
const removable = (agent: Agent) => agent.status === "active" || agent.status === "expired"

interface Sent {
  readonly agents: ReadonlyArray<AgentId>
  readonly foreign: ReadonlyArray<string>
}

// The removal is through once none of its agents is listed (removed agents aren't) and none of the other sessions is
// still held; an agent back in force means Base refused it.
const landingOf = (
  sent: Sent | undefined,
  agents: ReadonlyArray<Agent>,
  foreign: ReadonlyArray<string>
): Landing | undefined => {
  if (sent === undefined) return undefined
  const left = agents.filter((agent) => sent.agents.includes(agent.id))
  if (left.some(removable)) return "failed"
  return left.length === 0 && !foreign.some((id) => sent.foreign.includes(id)) ? "landed" : "pending"
}

/**
 * The kill switch's second half: every agent removed with one Face ID, their sessions revoked onchain at once, with
 * any session on the account bluechip didn't make.
 */
export function RemoveAllAgents(
  { onOpenChange }: Readonly<{ onOpenChange?: (open: boolean) => void }> = {}
) {
  const agents = useAtomValue(agentsAtom)
  const others = useAtomValue(foreignSessionsAtom)
  const removeAll = useAtomSet(removeAllAgentsAtom, { mode: "promise" })
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState<Sent | undefined>(undefined)
  // How many it asked about: the lists count none once they're on their way out.
  const [asked, setAsked] = useState({ agents: 0, foreign: 0 })

  const list = AsyncResult.isSuccess(agents) ? agents.value : []
  const foreign = AsyncResult.isSuccess(others) ? others.value.map((session) => session.permissionId) : []
  const count = list.filter(removable).length
  // The agents read as removing before the removal's answer comes back: the open dialog stays through it.
  if (count === 0 && foreign.length === 0 && sent === undefined && !open) return null
  const ask = removalAsk(asked.agents, asked.foreign)

  const send = async () => {
    try {
      const removed = await removeAll(RequestId.make(crypto.randomUUID()))
      setSent({
        agents: removed.agents.map((agent) => agent.id),
        foreign: removed.foreign.map((session) => session.permissionId)
      })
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

  return (
    <SettingsRow
      title="Remove all agents"
      description={removalRowText(foreign.length)}
    >
      <Button
        variant="danger"
        size="sm"
        onClick={() => {
          setSent(undefined)
          setAsked({ agents: count, foreign: foreign.length })
          setOpen(true)
          onOpenChange?.(true)
        }}
      >
        <Icon name="trash" size={14} />Remove all
      </Button>
      <SignedChangeDialog
        open={open}
        onClose={() => {
          setOpen(false)
          onOpenChange?.(false)
        }}
        send={send}
        landing={landingOf(sent, list, foreign)}
        words={{
          danger: true,
          keep: asked.agents + asked.foreign === 1 ? "Keep it" : "Keep them",
          title: ask.title,
          description: ask.description,
          action: "Remove with Face ID",
          pending: ask.pending,
          done: ask.done,
          doneDescription: ask.doneDescription,
          failed: ask.failed
        }}
      />
    </SettingsRow>
  )
}
