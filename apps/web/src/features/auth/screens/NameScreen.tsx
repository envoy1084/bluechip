import { accountArtSeed } from "@bluechip/domain/art/Art"
import { type AccountName, NAME_PARENT } from "@bluechip/domain/names/Name"
import { NameField } from "@bluechip/ui/bluechip/name-field"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { myNameAtom, nameSuggestionsAtom, primaryNameAtom } from "../../../atoms/names.ts"
import { OnboardingFrame, OnboardingTitle } from "../../../components/layout/OnboardingFrame.tsx"
import { NameClaimForm } from "../../../components/NameClaimForm.tsx"
import { SettingNameOnBase } from "../../../components/SettingNameOnBase.tsx"
import { SignedIn } from "../../../components/SignedIn.tsx"
import { useShowNameOnBase } from "../../../hooks/useShowNameOnBase.ts"
import { NAMES_UNAVAILABLE, SHOW_ON_BASE_ASK } from "../../../lib/nameWords.ts"
import type { PasskeyProblem } from "../../../lib/passkeyProblem.ts"

export function NameScreen() {
  return <SignedIn>{(me) => <PickName address={me.account.address} />}</SignedIn>
}

/**
 * Sign-up's optional name: the field starts on the first free suggestion from your display name, the others as
 * chips. Claim or Skip for now both go on to Add cash; when names can't be reached it says so and lets you go on.
 * Where the network offers it, Claim also sets the name on the account on Base, with the Face ID it starts.
 */
function PickName({ address }: Readonly<{ address: string }>) {
  const navigate = useNavigate()
  const mine = useAtomValue(myNameAtom)
  const suggestions = useAtomValue(nameSuggestionsAtom)
  const primary = useAtomValue(primaryNameAtom)
  const [claimed, setClaimed] = useState<AccountName | null>(null)
  // Set as the claim lands, before the name refetches: the screen holds here until Face ID is done.
  const [settingUp, setSettingUp] = useState<AccountName | null>(null)
  const { show, problem } = useShowNameOnBase()
  const next = () => void navigate({ to: "/welcome/deposit" })

  // Claim sets the name on Base too, with the Face ID the same tap starts; only a cancel or a failure stops here.
  const claimedName = async (name: AccountName) => {
    if (!offered) return next()
    setSettingUp(name)
    if (await show()) return next()
    setSettingUp(null)
    setClaimed(name)
  }

  const loading = AsyncResult.isInitial(mine) || AsyncResult.isInitial(suggestions)
  const unavailable = AsyncResult.isFailure(mine)
  const handles = AsyncResult.isSuccess(suggestions) ? suggestions.value.handles : []
  // Unknown until read, and hidden where this network can't show names; a failed read still offers it.
  const offered = !AsyncResult.isInitial(primary) &&
    !(AsyncResult.isSuccess(primary) && primary.value.status === "notOffered")

  const body = () => {
    if (claimed !== null) {
      return <ShowOnBase name={claimed} address={address} problem={problem} onDone={next} />
    }
    if (settingUp !== null) return <SettingNameOnBase name={settingUp} address={address} />
    if (loading) return <NameField state="loading" value="" onValueChange={() => undefined} status="idle" />
    if (unavailable) {
      return (
        <>
          <Alert variant="warning">
            <AlertDescription>{NAMES_UNAVAILABLE} You can claim one later in Settings.</AlertDescription>
          </Alert>
          <Button size="lg" className="w-full" onClick={next}>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        </>
      )
    }
    if (AsyncResult.isSuccess(mine) && mine.value !== null) {
      return (
        <>
          <NamePreview
            seed={accountArtSeed(address)}
            handle={mine.value.handle}
            parent={NAME_PARENT}
            address={address}
          />
          <Button size="lg" className="w-full" onClick={next}>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        </>
      )
    }

    return (
      <NameClaimForm
        initial={handles[0] ?? ""}
        suggestions={handles.slice(1)}
        submitLabel="Claim"
        secondary={<Button variant="ghost" onClick={next}>Skip for now</Button>}
        onClaimed={claimedName}
        preview={{ address }}
      />
    )
  }

  return (
    <OnboardingFrame step="Name">
      <OnboardingTitle title="Pick your name">Optional. People can send to it instead of your address.</OnboardingTitle>
      <section className="mt-2 grid w-full gap-4 rounded-[24px] bg-white/90 p-4 text-left shadow-e4 sm:p-5">
        {body()}
      </section>
    </OnboardingFrame>
  )
}

/**
 * The name claimed, when the Face ID that sets it on Base was cancelled or failed: why, Try again, or Continue. Either
 * way sign-up goes on: the name stays yours, and Settings offers to set it later.
 */
function ShowOnBase(
  { name, address, problem: first, onDone }: Readonly<{
    name: AccountName
    address: string
    problem: PasskeyProblem | undefined
    onDone: () => void
  }>
) {
  const { show, busy, problem } = useShowNameOnBase()
  const said = problem ?? first

  return (
    <>
      <NamePreview seed={accountArtSeed(address)} handle={name.handle} parent={NAME_PARENT} address={address} />
      <p role={said?.cancelled === false ? "alert" : undefined} className="text-body-sm text-g-600">
        {said === undefined
          ? SHOW_ON_BASE_ASK
          : `${said.text} It's yours either way; Settings can set it on Base later.`}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onDone} disabled={busy}>Continue</Button>
        <Button loading={busy} onClick={() => void show().then((sent) => sent && onDone())}>
          <Icon name="face-id" size={16} />Try again
        </Button>
      </div>
    </>
  )
}
