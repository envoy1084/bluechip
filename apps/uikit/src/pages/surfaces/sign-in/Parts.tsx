// The ways in, piece by piece: signing in with a passkey (`components/PasskeySignIn.tsx`), creating an account
// (`features/auth/screens/WelcomeScreen.tsx`) and eligibility (`EligibilityScreen.tsx`). Face ID is simulated and the
// address is an example.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { RadioCard, RadioCardContent, RadioCardIcon, RadioGroup } from "@bluechip/ui/components/radio-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { Seal } from "@bluechip/ui/motion/seal"
import { useState } from "react"
import { faceId, faceIdCancelled } from "../account-frames/faceId.ts"

/** The onboarding pages' title and the line under it. */
export function OnboardingTitle({ title, children }: Readonly<{ title: string; children?: string }>) {
  return (
    <>
      <h1 className="text-[28px] leading-[1.12] font-semibold tracking-[-0.035em] max-sm:text-2xl">{title}</h1>
      {children === undefined ? null : <p className="max-w-[42ch] text-[15px] text-g-600">{children}</p>}
    </>
  )
}

/**
 * Sign in with passkey: Face ID, then the app goes on (home, or eligibility when it isn't answered); a quiet note when
 * it's cancelled, a warning with the browser's reason (or ours) when it failed.
 */
export function PasskeySignIn(
  { outcome = "failed", reason, variant = "secondary", label = "Sign in with passkey" }: Readonly<{
    outcome?: "cancelled" | "failed"
    reason?: string
    variant?: "primary" | "secondary"
    label?: string
  }>
) {
  const [state, setState] = useState<"idle" | "waiting" | "failed" | "cancelled">("idle")

  const start = async () => {
    setState("waiting")
    await (outcome === "cancelled" ? faceIdCancelled() : faceId()).catch(() => undefined)
    setState(outcome)
  }

  return (
    <>
      <Button size="lg" variant={variant} className="w-full" loading={state === "waiting"} onClick={() => void start()}>
        <Icon name="face-id" size={18} />
        {label}
      </Button>
      {state === "failed" ?
        (
          <Alert variant="warning" className="w-full text-left">
            <AlertTitle>We couldn't sign you in</AlertTitle>
            <AlertDescription>
              {reason ?? "Try again, or create an account if this device has no bluechip passkey."}
            </AlertDescription>
          </Alert>
        ) :
        state === "cancelled" ?
        <output className="block text-label-sm text-g-600">You cancelled Face ID. Sign in when you're ready.</output> :
        null}
    </>
  )
}

/** Create account with Face ID, or sign in: then the account is ready, or why the passkey wasn't made. */
export function CreateAccount({ outcome }: Readonly<{ outcome: "created" | "cancelled" | "failed" }>) {
  const [phase, setPhase] = useState<"start" | "creating" | "cancelled" | "failed" | "created">("start")

  const create = async () => {
    setPhase("creating")
    await (outcome === "cancelled" ? faceIdCancelled() : faceId()).catch(() => undefined)
    setPhase(outcome)
  }

  if (phase === "created") {
    return (
      <section className="grid w-full animate-slide-up justify-items-center gap-1.5 rounded-[30px] bg-white/90 px-6 pt-7 pb-6 text-center shadow-e4">
        <Seal playing className="mb-1 size-[136px]" label="Passkey saved" />
        <OnboardingTitle title="Your account is ready" />
        <div className="mt-4 grid w-full justify-items-center gap-2 border-t border-g-100 pt-5">
          <span className="text-label-sm font-medium text-g-500">Your account on Base</span>
          <AddressChip address="0x5aE1c2B3d4E5f60718293a4B5c6D7e8F9012A3b4" />
          <Button size="lg" className="mt-4 w-full" onClick={() => setPhase("start")}>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        </div>
      </section>
    )
  }

  return (
    <div className="grid w-full justify-items-center gap-3.5 text-center">
      <OnboardingTitle title="Let agents invest for you, inside your limits" />
      {phase === "cancelled" ?
        (
          <output className="block text-label-sm text-g-600">
            You cancelled Face ID. Nothing was saved. Try again when you're ready.
          </output>
        ) :
        phase === "failed" ?
        (
          <Alert variant="warning" className="w-full text-left">
            <AlertTitle>Your passkey wasn't created</AlertTitle>
            <AlertDescription>Nothing was saved. Try again when you're ready.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="mt-2.5 grid w-full gap-2.5">
        <Button size="lg" className="w-full" loading={phase === "creating"} onClick={() => void create()}>
          <Icon name="face-id" size={18} />Create account with Face ID
        </Button>
        <PasskeySignIn />
      </div>
      <p className="text-[12px] text-g-500">
        By continuing you agree to the{" "}
        <span className="font-medium text-g-700 underline underline-offset-2">Terms</span> and the{" "}
        <span className="font-medium text-g-700 underline underline-offset-2">Risk disclosure</span>.
      </p>
    </div>
  )
}

/** Where you live, asked once after the account is made: a US answer has no way on, only Sign out. */
export function EligibilityChoice({ initial = "outsideUs" }: Readonly<{ initial?: "outsideUs" | "us" }>) {
  const [answer, setAnswer] = useState(initial)
  const [busy, setBusy] = useState(false)

  const go = () => {
    setBusy(true)
    setTimeout(() => setBusy(false), 700)
  }

  return (
    <div className="grid w-full gap-3.5 text-left">
      <OnboardingTitle title="Are you a US citizen or resident?">
        Tokenized US stocks can't be offered to US citizens or residents, so bluechip isn't available to them.
      </OnboardingTitle>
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
              We can't open an account for you. No money was moved, and you can delete the passkey from your device
              settings.
            </AlertDescription>
          </Alert>
        ) :
        (
          <p className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-gain">
            <Icon name="check-circle" size={14} />You can use bluechip.
          </p>
        )}
      {answer === "us" ?
        (
          <Button size="lg" variant="secondary" className="w-full" loading={busy} onClick={go}>
            <Icon name="logout" size={16} />Sign out
          </Button>
        ) :
        (
          <Button size="lg" className="w-full" loading={busy} onClick={go}>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        )}
    </div>
  )
}
