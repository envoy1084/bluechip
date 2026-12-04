import { agentArtSeed } from "@bluechip/domain/art/Art"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { meAtom } from "../atoms/account.ts"
import { agentsAtom } from "../atoms/agents.ts"

/**
 * Agents' butterfly seeds (`agentArtSeed`: the account's address and the agent's lane), the same ones their names'
 * avatars are drawn from. `seedOf` takes an agent's id; `nextSeed` is the agent being made's, on the next lane.
 * Until the account and agents are read, an agent's id stands in.
 */
export function useAgentSeed(): {
  readonly seedOf: (agentId: string) => string
  readonly nextSeed: string | null
} {
  const me = useAtomValue(meAtom)
  const agents = useAtomValue(agentsAtom)
  const account = AsyncResult.isSuccess(me) ? me.value.account.address : null
  const listed = AsyncResult.isSuccess(agents) ? agents.value : null
  const lanes = new Map(listed?.map((agent) => [agent.id as string, agent.lane]) ?? [])

  return {
    seedOf: (agentId) => {
      const lane = lanes.get(agentId)
      return account === null || lane === undefined ? agentId : agentArtSeed(account, lane)
    },
    nextSeed: account === null || listed === null ?
      null :
      agentArtSeed(account, Math.max(0, ...listed.map((agent) => agent.lane)) + 1)
  }
}
