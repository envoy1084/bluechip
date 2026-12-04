import { checkHandle } from "@bluechip/chain/ens/Handle"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { handleCheckAtom } from "../atoms/names.ts"
import { type NameFieldState, nameFieldState, type ServerCheck } from "../lib/nameField.ts"

// Typing settles for this long before the server is asked.
const SETTLE_MS = 300

/**
 * Where `typed` stands as a name: its rules at once (ENSIP-15 and bluechip's, in the browser), then whether it's free,
 * from the server once typing settles. `current` is your handle, `taken` the handles a claim just found taken.
 */
export function useNameCheck(
  typed: string,
  { current, taken }: { readonly current: string | null; readonly taken: ReadonlyArray<string> }
): NameFieldState {
  const local = checkHandle(typed)
  const askable = local.problem === null && local.handle !== current ? local.handle : ""
  const [settled] = useDebouncedValue(askable, { wait: SETTLE_MS })
  const result = useAtomValue(handleCheckAtom(settled))

  const server: ServerCheck = settled === "" ?
    { handle: "", answer: "waiting" } :
    AsyncResult.isSuccess(result) ?
    { handle: settled, answer: result.value.status } :
    AsyncResult.isFailure(result) ?
    { handle: settled, answer: "unavailable" } :
    { handle: settled, answer: "waiting" }

  return nameFieldState({ local, server, current, taken })
}
