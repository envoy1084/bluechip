import { NameOnBase } from "@bluechip/ui/bluechip/name-on-base"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { useInterval } from "usehooks-ts"
import { primaryNameAtom } from "../../../atoms/names.ts"
import { useShowNameOnBase } from "../../../hooks/useShowNameOnBase.ts"
import { nameOnBaseText } from "../../../lib/nameWords.ts"
import { nameOnBaseStatus } from "../model/nameOnBase.ts"

// Once sent, Base has it within seconds: look again this often until it shows.
const LOOK_AGAIN_MS = 3000

/**
 * Whether Base shows your account as `name`, with Show on Base (one Face ID) while it doesn't. Nothing where this
 * network can't show it. Keyed by the name, so a changed name starts over as not shown.
 */
export function ShownOnBaseRow({ name }: Readonly<{ name: string }>) {
  const primary = useAtomValue(primaryNameAtom)
  const refresh = useAtomRefresh(primaryNameAtom)
  const { show, busy, problem } = useShowNameOnBase()
  const [sent, setSent] = useState(false)

  const read = AsyncResult.isSuccess(primary) ? primary.value.status : AsyncResult.isFailure(primary) ? "unknown" : null
  const status = nameOnBaseStatus(read, sent)

  useInterval(refresh, status === "showing" ? LOOK_AGAIN_MS : null)
  if (status === null) return null

  return (
    <NameOnBase
      status={status}
      description={nameOnBaseText(status, name)}
      busy={busy}
      problem={problem === undefined ? undefined : { text: problem.text, quiet: problem.cancelled }}
      onShow={() => void show().then(setSent)}
    />
  )
}
