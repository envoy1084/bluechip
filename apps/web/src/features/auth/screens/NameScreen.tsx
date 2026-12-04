import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { NameField } from "@bluechip/ui/bluechip/name-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { myNameAtom, nameSuggestionsAtom } from "../../../atoms/names.ts"
import { OnboardingFrame, OnboardingTitle } from "../../../components/layout/OnboardingFrame.tsx"
import { NameClaimForm } from "../../../components/NameClaimForm.tsx"
import { SignedIn } from "../../../components/SignedIn.tsx"
import { NAMES_UNAVAILABLE } from "../../../lib/nameWords.ts"

export function NameScreen() {
  return <SignedIn>{(me) => <PickName address={me.account.address} />}</SignedIn>
}

/**
 * Sign-up's optional name: the field starts on the first free suggestion from your display name, the others as
 * chips. Claim or Skip for now both go on to Add cash; when names can't be reached it says so and lets you go on.
 */
function PickName({ address }: Readonly<{ address: string }>) {
  const navigate = useNavigate()
  const mine = useAtomValue(myNameAtom)
  const suggestions = useAtomValue(nameSuggestionsAtom)
  const next = () => void navigate({ to: "/welcome/deposit" })

  const loading = AsyncResult.isInitial(mine) || AsyncResult.isInitial(suggestions)
  const unavailable = AsyncResult.isFailure(mine)
  const handles = AsyncResult.isSuccess(suggestions) ? suggestions.value.handles : []

  return (
    <OnboardingFrame step="Name">
      <div className="grid w-full gap-3.5 text-left">
        <OnboardingTitle title="Pick your name">
          A name like alice.bchip.eth points to your account, so people can send to it instead of a long address. It's
          optional.
        </OnboardingTitle>
        {loading ?
          <NameField state="loading" value="" onValueChange={() => undefined} status="idle" /> :
          unavailable ?
          (
            <>
              <Alert variant="warning">
                <AlertDescription>{NAMES_UNAVAILABLE} You can claim one later in Settings.</AlertDescription>
              </Alert>
              <Button size="lg" className="w-full" onClick={next}>
                Continue<Icon name="arrow-right" size={16} />
              </Button>
            </>
          ) :
          AsyncResult.isSuccess(mine) && mine.value !== null ?
          (
            <>
              <NameBadge name={mine.value.name} address={address} className="justify-self-start" />
              <Button size="lg" className="w-full" onClick={next}>
                Continue<Icon name="arrow-right" size={16} />
              </Button>
            </>
          ) :
          (
            <NameClaimForm
              initial={handles[0] ?? ""}
              suggestions={handles.slice(1)}
              submitLabel="Claim"
              secondary={<Button variant="ghost" onClick={next}>Skip for now</Button>}
              onClaimed={next}
            />
          )}
      </div>
    </OnboardingFrame>
  )
}
