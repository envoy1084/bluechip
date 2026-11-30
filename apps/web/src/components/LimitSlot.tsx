import { EntitlementKey } from "@bluechip/domain/plans/Entitlements"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { type ReactNode, useEffect } from "react"
import { limitRefusalsAtom } from "../atoms/limits.ts"
import { useNow } from "../hooks/useNow.ts"
import { limitNotice, refusalFor } from "../lib/limitWords.ts"

/**
 * Where a form's limit notice goes: when a request it sent (or any other) was refused by one of `limits`, the plan's
 * limit in words with when it resets. Nothing otherwise. The refusal is forgotten when the form goes.
 */
export function LimitSlot(
  { limits, action, className }: Readonly<{
    limits: ReadonlyArray<EntitlementKey>
    /** What you can do now: see your plan, remove an agent. */
    action?: ReactNode
    className?: string
  }>
) {
  const refusals = useAtomValue(limitRefusalsAtom)
  const forget = useAtomSet(limitRefusalsAtom)
  const now = useNow(60_000)

  // By value: a form passes its limits inline, a new array each render, and forgetting must wait for the form to go.
  const named = limits.join(" ")
  useEffect(() => () => forget(EntitlementKey.literals.filter((key) => named.split(" ").includes(key))), [
    forget,
    named
  ])

  const refusal = refusalFor(refusals, limits, now)
  if (refusal === undefined) return null

  const notice = limitNotice(refusal)
  return (
    <LimitNotice
      title={notice.title}
      {...(notice.resetsAt === undefined ? {} : { resetsAt: notice.resetsAt })}
      {...(action === undefined ? {} : { action })}
      {...(className === undefined ? {} : { className })}
    >
      {notice.text}
    </LimitNotice>
  )
}
