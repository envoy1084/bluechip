import { NotFound } from "@bluechip/domain/Errors"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { resolveNameAtom } from "../atoms/funding.ts"
import { type NameLookup, recipientInput, type RecipientView, recipientView } from "../model/recipient.ts"

// Typing settles for this long before a name is looked up.
const SETTLE_MS = 300

/** Where `typed` sends: an address at once, a name once typing settles and the server has looked it up. */
export function useRecipient(typed: string, acknowledged: boolean): RecipientView {
  const input = recipientInput(typed)
  const [settled] = useDebouncedValue(input._tag === "name" ? input.name : "", { wait: SETTLE_MS })
  const result = useAtomValue(resolveNameAtom(settled))

  const lookup: NameLookup = {
    name: settled,
    answer: AsyncResult.isSuccess(result) ?
      result.value :
      AsyncResult.isFailure(result) ?
      Option.getOrUndefined(Cause.findErrorOption(result.cause)) instanceof NotFound ? "notFound" : "unavailable" :
      "waiting"
  }
  return recipientView(input, lookup, acknowledged)
}
