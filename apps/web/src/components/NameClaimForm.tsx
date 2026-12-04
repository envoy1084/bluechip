import { Unavailable } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { type AccountName, NameRefused } from "@bluechip/domain/names/Name"
import { NameField, type NameFieldStatus } from "@bluechip/ui/bluechip/name-field"
import { Button } from "@bluechip/ui/components/button"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { type ReactNode, useState } from "react"
import { claimNameAtom } from "../atoms/names.ts"
import { useNameCheck } from "../hooks/useNameCheck.ts"
import { accountReactivityKey } from "../lib/api/client.ts"
import { localTimeZone } from "../lib/localTime.ts"
import type { NameFieldState } from "../lib/nameField.ts"
import { NAME_PRIVACY, NAME_SUFFIX, nameFieldText, NAMES_UNAVAILABLE, refusalText } from "../lib/nameWords.ts"

const NO_SUGGESTIONS: ReadonlyArray<string> = []

const STATUS: Readonly<Record<NameFieldState["_tag"], NameFieldStatus>> = {
  idle: "idle",
  checking: "checking",
  available: "available",
  taken: "taken",
  refused: "refused",
  yours: "idle",
  unavailable: "refused"
}

/**
 * Picking a name under bchip.eth: the field checked as you type, its suggestions, the privacy line, and the claim
 * (`submitLabel`) beside `secondary` (Skip for now, Cancel), with any more choices (`children`) above them. A claim refused as taken marks the field taken in place;
 * when names can't be reached it says so, and `secondary` stays the way on.
 */
export function NameClaimForm(
  {
    current = null,
    initial = "",
    suggestions = NO_SUGGESTIONS,
    submitLabel,
    secondary,
    disabled = false,
    onClaimed,
    children
  }: Readonly<{
    /** Your handle, when you're changing it. */
    current?: string | null
    initial?: string
    suggestions?: ReadonlyArray<string>
    submitLabel: string
    secondary?: ReactNode
    disabled?: boolean
    onClaimed: (name: AccountName) => void
    /** More choices above the buttons (sign-up's Show this name on Base). */
    children?: ReactNode
  }>
) {
  const claim = useAtomSet(claimNameAtom, { mode: "promise" })
  const [typed, setTyped] = useState(initial)
  const [taken, setTaken] = useState<ReadonlyArray<string>>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)
  const state = useNameCheck(typed, { current, taken })

  const submit = async () => {
    if (state._tag !== "available") return
    const handle = state.handle
    setClaiming(true)
    setProblem(null)
    await claim({
      payload: { requestId: RequestId.make(crypto.randomUUID()), handle },
      reactivityKeys: [accountReactivityKey]
    })
      .then(onClaimed, (error: unknown) => {
        if (error instanceof NameRefused && error.reason === "taken") setTaken((before) => [...before, handle])
        else if (error instanceof NameRefused) setProblem(refusalText(error, localTimeZone()))
        else setProblem(error instanceof Unavailable ? NAMES_UNAVAILABLE : "We couldn't claim that name. Try again.")
      })
      .finally(() => setClaiming(false))
  }

  return (
    <form
      className="grid w-full gap-3.5 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <NameField
        value={typed}
        onValueChange={(value) => {
          setTyped(value)
          setProblem(null)
        }}
        status={STATUS[state._tag]}
        message={nameFieldText(state)}
        suggestions={suggestions}
        suffix={NAME_SUFFIX}
        disabled={disabled || claiming}
      />
      <p className="text-label-sm text-pretty text-g-600">{NAME_PRIVACY}</p>
      {children}
      {problem === null ? null : <p role="alert" className="text-label-sm font-medium text-loss">{problem}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {secondary}
        <Button type="submit" disabled={disabled || state._tag !== "available"} loading={claiming}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
