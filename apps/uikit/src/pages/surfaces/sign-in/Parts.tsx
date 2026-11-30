// The ways in, piece by piece: signing in with a passkey (`PasskeySignIn` in `features/auth/`), eligibility, and a
// recovery's steps (`RecoverScreen` in `features/recover/`). Face ID is simulated.
import { Outcome, type OutcomeTone } from "@bluechip/ui/bluechip/outcome"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { RadioCard, RadioCardContent, RadioCardIcon, RadioGroup } from "@bluechip/ui/components/radio-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { faceId, faceIdCancelled } from "../account-frames/faceId.ts"

type SignInResult = "idle" | "signedIn" | "cancelled" | "failed"

/** Sign in with passkey: Face ID, then signed in, a quiet note when it's cancelled, or a warning when it failed. */
export function PasskeySignIn({ outcome = "signedIn", variant = "secondary", label = "Sign in with passkey" }: {
  readonly outcome?: Exclude<SignInResult, "idle">
  readonly variant?: "primary" | "secondary"
  readonly label?: string
}) {
  const [waiting, setWaiting] = useState(false)
  const [result, setResult] = useState<SignInResult>("idle")

  const signIn = async () => {
    setWaiting(true)
    setResult("idle")
    await (outcome === "cancelled" ? faceIdCancelled() : faceId()).catch(() => undefined)
    setWaiting(false)
    setResult(outcome)
  }

  return (
    <div className="grid gap-2.5 text-center">
      <Button size="lg" variant={variant} className="w-full" loading={waiting} onClick={() => void signIn()}>
        <Icon name="face-id" size={18} />
        {label}
      </Button>
      {result === "failed" ?
        (
          <Alert variant="warning" className="w-full text-left">
            <AlertTitle>We couldn't sign you in</AlertTitle>
            <AlertDescription>Try again, or create an account if this device has no bluechip passkey.</AlertDescription>
          </Alert>
        ) :
        result === "cancelled" ?
        <output className="block text-label-sm text-g-600">You cancelled Face ID. Sign in when you're ready.</output> :
        result === "signedIn" ?
        <output className="block text-label-sm font-medium text-gain">Signed in. Taking you home.</output> :
        null}
    </div>
  )
}

/** Where you live, asked before you add cash: a US answer has no way on, only Sign out. */
export function EligibilityChoice({ initial = "outsideUs" }: { readonly initial?: "outsideUs" | "us" }) {
  const [answer, setAnswer] = useState(initial)
  const [saved, setSaved] = useState(false)

  if (saved) {
    return (
      <Outcome
        tone="success"
        title={answer === "us" ? "You're signed out" : "You can use bluechip"}
        description={answer === "us" ? "No money was moved." : "Add cash next."}
        actions={<Button variant="secondary" onClick={() => setSaved(false)}>Back</Button>}
      />
    )
  }

  return (
    <div className="grid w-full gap-3.5">
      <RadioGroup
        aria-label="Where you live"
        value={answer}
        onValueChange={(value) => setAnswer(value === "us" ? "us" : "outsideUs")}
        className="gap-2.5"
      >
        <RadioCard value="outsideUs" className="items-center">
          <RadioCardIcon>
            <Icon name="globe" size={18} />
          </RadioCardIcon>
          <RadioCardContent>
            <strong>Outside the United States</strong>I'm neither a US citizen nor a US resident
          </RadioCardContent>
        </RadioCard>
        <RadioCard value="us" className="items-center">
          <RadioCardIcon>
            <Icon name="flag" size={18} />
          </RadioCardIcon>
          <RadioCardContent>
            <strong>In the United States</strong>I live in the US, or I'm a US citizen anywhere
          </RadioCardContent>
        </RadioCard>
      </RadioGroup>
      {answer === "us" ?
        (
          <Alert variant="warning">
            <AlertTitle>bluechip isn't available in the US</AlertTitle>
            <AlertDescription>
              No money was moved. You can delete the passkey from your device settings.
            </AlertDescription>
          </Alert>
        ) :
        null}
      <Button
        size="lg"
        variant={answer === "us" ? "secondary" : "primary"}
        className="w-full"
        onClick={() => setSaved(true)}
      >
        {answer === "us" ?
          (
            <>
              <Icon name="logout" size={16} />Sign out
            </>
          ) :
          (
            <>
              Continue<Icon name="arrow-right" size={16} />
            </>
          )}
      </Button>
    </div>
  )
}

export type RecoverStep = "ask" | "waiting" | "ready" | "completed"

const STEPS: Readonly<Record<RecoverStep, { tone: OutcomeTone; title: string; description: string }>> = {
  ask: {
    tone: "neutral",
    title: "Ask for a recovery",
    description:
      "Make a passkey on this device, then touch your recovery key. It replaces your passkeys 48 hours later."
  },
  waiting: {
    tone: "neutral",
    title: "Your recovery is waiting",
    description: "Come back from Wed 2 Dec, 09:40 and use your recovery key again. Until then, the owner can cancel it."
  },
  ready: { tone: "neutral", title: "Your recovery is ready", description: "Touch your recovery key once more." },
  completed: {
    tone: "success",
    title: "Your account is yours again",
    description: "This device's new passkey owns it."
  }
}

const NEXT: Readonly<
  Partial<Record<RecoverStep, readonly [label: string, icon: "key" | "face-id", next: RecoverStep]>>
> = {
  ask: ["Make a passkey and ask", "face-id", "waiting"],
  ready: ["Recover my account", "key", "completed"]
}

/** Where a recovery stands, with the one thing to do next. */
export function RecoverStepCard({ step: initial }: { readonly step: RecoverStep }) {
  const [step, setStep] = useState(initial)
  const [busy, setBusy] = useState(false)
  const next = NEXT[step]

  return (
    <div className="grid w-full justify-items-center gap-3">
      <Outcome tone={STEPS[step].tone} size="page" title={STEPS[step].title} description={STEPS[step].description} />
      {next === undefined ? null : (
        <Button
          size="lg"
          className="w-full"
          loading={busy}
          onClick={() => {
            setBusy(true)
            void faceId().then(() => {
              setBusy(false)
              setStep(next[2])
            })
          }}
        >
          <Icon name={next[1]} size={18} />
          {next[0]}
        </Button>
      )}
      {step === "completed" ? <PasskeySignIn variant="primary" label="Sign in with your new passkey" /> : null}
    </div>
  )
}
