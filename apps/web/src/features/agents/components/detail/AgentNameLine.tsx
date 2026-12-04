import type { Agent } from "@bluechip/domain/agents/Agent"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { AgentName } from "@bluechip/ui/bluechip/agent-name"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentNamesAtom, agentProfileAtom } from "../../../../atoms/names.ts"

/**
 * The agent's name under its account's, with Copy, the check against Base ("Checked on chain") and its public
 * profile; nothing for an agent without a name.
 */
export function AgentNameLine({ agent }: Readonly<{ agent: Agent }>) {
  const names = useAtomValue(agentNamesAtom)
  const name = AsyncResult.isSuccess(names) ? names.value.names[agent.id] : undefined
  if (name === undefined) return null

  return <NamedLine name={name} />
}

function NamedLine({ name }: Readonly<{ name: string }>) {
  const label = name.slice(0, -(NAME_PARENT.length + 1))
  const profile = useAtomValue(agentProfileAtom(label))
  const status = AsyncResult.isSuccess(profile) ? profile.value.check.status : "unknown"

  return (
    <AgentName
      name={name}
      check={status === "unreadable" ? "unknown" : status}
      profile={
        <Link
          to="/agent/$label"
          params={{ label }}
          className="text-label-sm font-medium text-blue hover:underline"
        >
          View profile
        </Link>
      }
    />
  )
}
