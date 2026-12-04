// The label a new agent's name takes under yours, chosen in the review: `fast-mover` of
// `fast-mover.alice.bchip.eth`. Checked as you type against the rules a name keeps and your other agents' labels;
// the server checks it again when the agent is made.
import { checkHandle } from "@bluechip/chain/ens/Handle"
import type { NameFieldState } from "../../../lib/nameField.ts"

/**
 * Where a typed label stands, under `handle`: nothing typed, a rule it breaks, another of your agents' (`taken`, as
 * `label.handle`), or available.
 */
export const agentLabelState = (typed: string, handle: string, taken: ReadonlySet<string>): NameFieldState => {
  if (typed.trim() === "") return { _tag: "idle" }
  const { handle: label, problem } = checkHandle(typed)
  if (problem !== null) return { _tag: "refused", handle: label, reason: problem }
  return taken.has(`${label}.${handle}`) ? { _tag: "taken", handle: label } : { _tag: "available", handle: label }
}
