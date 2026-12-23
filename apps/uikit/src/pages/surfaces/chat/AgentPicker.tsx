// Who a new conversation's trades go through, in the composer's corner (`AgentPicker` in the web): one of your agents,
// or your own account, each agent's butterfly with its state's dot; once the conversation starts it stays, shown as its
// name alone.
import { AccountAvatar, AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { AGENTS } from "./examples.ts"

const ACCOUNT = "account"

export function AgentPicker({ agentId, onChange, locked = false }: {
  readonly agentId: string | null
  readonly onChange?: (agentId: string | null) => void
  readonly locked?: boolean
}) {
  const picked = AGENTS.find((agent) => agent.id === agentId)
  const name = (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {picked === undefined
        ? <AccountAvatar size="sm" aria-hidden />
        : <AgentAvatar seed={picked.id} status={picked.status} size="sm" />}
      <span className="truncate">{picked?.name ?? "My account"}</span>
    </span>
  )

  if (locked) {
    return <span className="inline-flex min-w-0 items-center text-label-sm font-medium text-g-600">{name}</span>
  }

  return (
    <Select
      value={picked?.id ?? ACCOUNT}
      onValueChange={(value) => onChange?.(value === ACCOUNT || value === null ? null : value)}
    >
      <SelectTrigger
        size="sm"
        aria-label={`Trades go through: ${picked?.name ?? "My account"}`}
        className="w-auto max-w-[220px] gap-1.5"
      >
        <SelectValue>{() => name}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ACCOUNT}>
          <AccountAvatar size="sm" aria-hidden />My account
        </SelectItem>
        {AGENTS.map((agent) => (
          <SelectItem key={agent.id} value={agent.id}>
            <AgentAvatar seed={agent.id} status={agent.status} size="sm" />
            {agent.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
