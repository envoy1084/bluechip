import type { AccountName } from "@bluechip/domain/names/Name"
import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { NameField } from "@bluechip/ui/bluechip/name-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useId, useState } from "react"
import { myNameAtom, nameSuggestionsAtom, primaryNameAtom } from "../../../atoms/names.ts"
import { OnboardingFrame, OnboardingTitle } from "../../../components/layout/OnboardingFrame.tsx"
import { NameClaimForm } from "../../../components/NameClaimForm.tsx"
import { SignedIn } from "../../../components/SignedIn.tsx"
import { useShowNameOnBase } from "../../../hooks/useShowNameOnBase.ts"
import { NAMES_UNAVAILABLE, SHOW_ON_BASE_ASK, SHOW_ON_BASE_LABEL } from "../../../lib/nameWords.ts"

export function NameScreen() {
  return <SignedIn>{(me) => <PickName address={me.account.address} />}</SignedIn>
}

/**
 * Sign-up's optional name: the field starts on the first free suggestion from your display name, the others as
 * chips. Claim or Skip for now both go on to Add cash; when names can't be reached it says so and lets you go on.
 * With Show this name on Base on (where the network offers it), a claim asks for one more Face ID first.
 */
function PickName({ address }: Readonly<{ address: string }>) {
  const navigate = useNavigate()
  const mine = useAtomValue(myNameAtom)
  const suggestions = useAtomValue(nameSuggestionsAtom)
  const primary = useAtomValue(primaryNameAtom)
  const [showOnBase, setShowOnBase] = useState(true)
  const [claimed, setClaimed] = useState<AccountName | null>(null)
  const switchId = useId()
  const next = () => void navigate({ to: "/welcome/deposit" })

  const loading = AsyncResult.isInitial(mine) || AsyncResult.isInitial(suggestions)
  const unavailable = AsyncResult.isFailure(mine)
  const handles = AsyncResult.isSuccess(suggestions) ? suggestions.value.handles : []
  // Unknown until read, and hidden where this network can't show names; a failed read still offers it.
  const offered = !AsyncResult.isInitial(primary) &&
    !(AsyncResult.isSuccess(primary) && primary.value.status === "notOffered")

  const body = () => {
    if (claimed !== null) return <ShowOnBase name={claimed} address={address} onDone={next} />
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
          <NameBadge name={mine.value.name} address={address} className="justify-self-start" />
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
        onClaimed={(name) => offered && showOnBase ? setClaimed(name) : next()}
      >
        {offered ?
          (
            <label htmlFor={switchId} className="flex items-center justify-between gap-3 text-body-sm font-medium">
              {SHOW_ON_BASE_LABEL}
              <Switch id={switchId} checked={showOnBase} onCheckedChange={setShowOnBase} />
            </label>
          ) :
          null}
      </NameClaimForm>
    )
  }

  return (
    <OnboardingFrame step="Name">
      <div className="grid w-full gap-3.5 text-left">
        <OnboardingTitle title="Pick your name">
          A name like alice.bchip.eth points to your account, so people can send to it instead of a long address. It's
          optional.
        </OnboardingTitle>
        {body()}
      </div>
    </OnboardingFrame>
  )
}

/**
 * The name just claimed, and one more Face ID to show it on Base. Whether it goes, is cancelled or fails, sign-up goes
 * on: the name stays yours, and Settings offers to show it later.
 */
function ShowOnBase(
  { name, address, onDone }: Readonly<{ name: AccountName; address: string; onDone: () => void }>
) {
  const { show, busy } = useShowNameOnBase()

  return (
    <>
      <NameBadge name={name.name} address={address} className="justify-self-start" />
      <p className="text-body-sm text-g-600">{SHOW_ON_BASE_ASK}</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onDone} disabled={busy}>Not now</Button>
        <Button loading={busy} onClick={() => void show().then(onDone)}>
          <Icon name="face-id" size={16} />Show with Face ID
        </Button>
      </div>
    </>
  )
}
