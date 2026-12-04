import { agentLabel, agentNameOf } from "@bluechip/domain/names/AgentName"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentNamesAtom, myNameAtom } from "../../../atoms/names.ts"

/**
 * The name an agent called `agentName` gets when it's locked (`momentum.alice.bchip.eth`), as the server gives it:
 * under your handle, numbered past your other agents'. `null` without a name of your own, or until both are read.
 */
export function useFutureAgentName(agentName: string): string | null {
  const mine = useAtomValue(myNameAtom)
  const names = useAtomValue(agentNamesAtom)
  if (!AsyncResult.isSuccess(mine) || mine.value === null || !AsyncResult.isSuccess(names)) return null

  const taken = new Set(Object.values(names.value.names).map((name) => name.slice(0, -(NAME_PARENT.length + 1))))
  return agentNameOf(agentLabel(agentName, mine.value.handle, taken))
}
