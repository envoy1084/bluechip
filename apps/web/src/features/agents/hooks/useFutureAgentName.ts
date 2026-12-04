import { agentLabel, agentNameOf } from "@bluechip/domain/names/AgentName"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentNamesAtom, myNameAtom } from "../../../atoms/names.ts"

/** The name a new agent gets once locked, and what choosing another needs to know. */
export interface FutureAgentName {
  /** `momentum.alice.bchip.eth`. */
  readonly name: string
  /** Its label under your handle: `momentum`. */
  readonly label: string
  /** Your handle. */
  readonly handle: string
  /** Your other agents' labels (`momentum.alice`). */
  readonly taken: ReadonlySet<string>
}

/**
 * The name an agent called `agentName` gets when it's locked, as the server gives it: the label you chose, or one made
 * from its name, numbered past your other agents'. `null` without a name of your own, or until both are read.
 */
export function useFutureAgentName(agentName: string, chosen: string | null = null): FutureAgentName | null {
  const mine = useAtomValue(myNameAtom)
  const names = useAtomValue(agentNamesAtom)
  if (!AsyncResult.isSuccess(mine) || mine.value === null || !AsyncResult.isSuccess(names)) return null

  const handle = mine.value.handle
  const taken = new Set(Object.values(names.value.names).map((name) => name.slice(0, -(NAME_PARENT.length + 1))))
  const full = chosen !== null && !taken.has(`${chosen}.${handle}`) ?
    `${chosen}.${handle}` :
    agentLabel(agentName, handle, taken)
  return { name: agentNameOf(full), label: full.slice(0, -(handle.length + 1)), handle, taken }
}
