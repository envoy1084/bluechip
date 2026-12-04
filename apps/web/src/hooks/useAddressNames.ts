import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { addressNamesAtom } from "../atoms/names.ts"
import { addressesKey } from "../lib/addressNames.ts"

/**
 * The name Base shows for each of `addresses`, asked once for them all: `null` while it's read, can't be, or there's
 * none, so a list shows the address until a name arrives and never waits for it.
 */
export function useAddressNames(addresses: ReadonlyArray<string>): (address: string) => string | null {
  const result = useAtomValue(addressNamesAtom(addressesKey(addresses)))
  const names = AsyncResult.isSuccess(result) ? result.value.names : {}
  return (address) => names[address.toLowerCase()] ?? null
}
