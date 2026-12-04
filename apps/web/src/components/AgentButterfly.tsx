import { AgentAvatar, type AgentAvatarProps } from "@bluechip/ui/bluechip/agent-avatar"
import { useAgentSeed } from "../hooks/useAgentSeed.ts"

/** An agent's butterfly by its id: `AgentAvatar` drawn from its seed (its account and lane). */
export function AgentButterfly({ agentId, ...props }: Omit<AgentAvatarProps, "seed"> & { readonly agentId: string }) {
  const { seedOf } = useAgentSeed()
  return <AgentAvatar seed={seedOf(agentId)} {...props} />
}
