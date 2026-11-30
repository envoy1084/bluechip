// The ways in as the web app lays them out: the welcome page (create an account or sign in), eligibility, and recovery
// with a recovery key (`WelcomeScreen`, `EligibilityScreen` in `features/auth/`, `RecoverScreen` in `features/recover/`).
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { Outcome, type OutcomeTone } from "@bluechip/ui/bluechip/outcome"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { RadioCard, RadioCardContent, RadioCardIcon, RadioGroup } from "@bluechip/ui/components/radio-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { Halftone } from "@bluechip/ui/motion/halftone"
import { Seal } from "@bluechip/ui/motion/seal"
import { useState } from "react"
import { OnboardingFrame, OnboardingTitle } from "../account-frames/Onboarding.tsx"

export type SignInState = "idle" | "failed" | "cancelled"

/** The one way to sign in (`PasskeySignIn`): Sign in with passkey, and a quiet note or a warning when it didn't. */
export function PasskeySignIn({ state = "idle", variant = "secondary", label = "Sign in with passkey" }: {
  readonly state?: SignInState
  readonly variant?: "primary" | "secondary"
  readonly label?: string
}) {
  const [waiting, setWaiting] = useState(false)
  return (
    <>
      <Button
        size="lg"
        variant={variant}
        className="w-full"
        loading={waiting}
        onClick={() => {
          setWaiting(true)
          setTimeout(() => setWaiting(false), 1200)
        }}
      >
        <Icon name="face-id" size={18} />
        {label}
      </Button>
      {state === "failed" ?
        (
          <Alert variant="warning" className="w-full text-left">
            <AlertTitle>We couldn't sign you in</AlertTitle>
            <AlertDescription>Try again, or create an account if this device has no bluechip passkey.</AlertDescription>
          </Alert>
        ) :
        state === "cancelled" ?
        <output className="block text-label-sm text-g-600">You cancelled Face ID. Sign in when you're ready.</output> :
        null}
    </>
  )
}

export function WelcomeScreen({ state }: { readonly state: "start" | "failed" | "created" }) {
  if (state === "created") {
    return (
      <OnboardingFrame step="Account">
        <section className="grid w-full animate-slide-up justify-items-center gap-1.5 rounded-[30px] bg-white/90 px-6 pt-7 pb-6 shadow-e4">
          <Seal playing className="mb-1 size-[136px]" label="Passkey saved" />
          <OnboardingTitle title="Your account is ready" />
          <p className="text-label-sm text-gain">Passkey saved with Face ID</p>
          <div className="mt-4 grid w-full justify-items-center gap-2 border-t border-g-100 pt-5">
            <span className="text-label-sm font-medium text-g-500">Your account on Base</span>
            <AddressChip address="0x4f2a9c1e7b3d5f8a0c6e2b9d1f4a7c3e5b8d0f6a" />
            <Button size="lg" className="mt-4 w-full">
              Continue<Icon name="arrow-right" size={16} />
            </Button>
          </div>
        </section>
      </OnboardingFrame>
    )
  }

  return (
    <OnboardingFrame step="Account">
      <div className="-mb-1.5 size-[210px]">
        <Halftone scene="logo" className="size-full" />
      </div>
      <OnboardingTitle title="Let agents invest for you, inside your limits">
        Agents trade tokenized US stocks for you, only within limits you set.
      </OnboardingTitle>
      {state === "failed" ?
        (
          <Alert variant="warning" className="w-full text-left">
            <AlertTitle>Your passkey wasn't created</AlertTitle>
            <AlertDescription>Nothing was saved. Try again when you're ready.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="mt-2.5 grid w-full gap-2.5">
        <Button size="lg" className="w-full">
          <Icon name="face-id" size={18} />Create account with Face ID
        </Button>
        <PasskeySignIn />
        <Button size="lg" variant="ghost" className="w-full">Lost your passkey? Recover your account</Button>
      </div>
      <p className="text-[12px] text-g-500">
        By continuing you agree to the{" "}
        <a href="#screen" className="font-medium text-g-700 underline underline-offset-2">Terms</a> and the{" "}
        <a href="#screen" className="font-medium text-g-700 underline underline-offset-2">Risk disclosure</a>.
      </p>
    </OnboardingFrame>
  )
}

/** Where you live, saved before you add cash: a US answer is saved as soon as it's picked, and there's no way on. */
export function EligibilityChoice({ initial = "outsideUs" }: { readonly initial?: "outsideUs" | "us" }) {
  const [answer, setAnswer] = useState(initial)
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
          <Button size="lg" variant="secondary" className="w-full">
            <Icon name="logout" size={16} />Sign out
          </Button>
        ) :
        (
          <Button size="lg" className="w-full">
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        )}
    </div>
  )
}

export function EligibilityScreen({ initial }: { readonly initial?: "outsideUs" | "us" }) {
  return (
    <OnboardingFrame step="Eligibility">
      <EligibilityChoice {...(initial === undefined ? {} : { initial })} />
    </OnboardingFrame>
  )
}

export type RecoverStep = "start" | "ask" | "waiting" | "ready" | "completed"

const STEPS: Readonly<
  Record<Exclude<RecoverStep, "start">, { tone: OutcomeTone; title: string; description: string }>
> = {
  ask: {
    tone: "neutral",
    title: "Ask for a recovery",
    description:
      "Make a new passkey on this device, then touch your recovery key. Your passkeys are replaced 48 hours later, unless the account's owner cancels."
  },
  waiting: {
    tone: "neutral",
    title: "Your recovery is waiting",
    description:
      "It can go through from Wed 2 Dec, 09:40. Come back then and use your recovery key again. Your account's owner is told on every channel and can cancel it until then."
  },
  ready: {
    tone: "neutral",
    title: "Your recovery is ready",
    description: "Touch your recovery key once more and this device's new passkey owns your account."
  },
  completed: {
    tone: "success",
    title: "Your account is yours again",
    description: "This device's new passkey owns your account and the old passkeys were removed."
  }
}

/** Recovering with the recovery key, step by step (`recoverStep`): sign in with it, ask, wait 48 hours, recover. */
export function RecoverScreen({ step }: { readonly step: RecoverStep }) {
  return (
    <OnboardingFrame>
      {step === "start" ?
        (
          <>
            <Illustration name="passkey" size={56} />
            <OnboardingTitle title="Recover your account">
              Lost every passkey? Use your recovery key: the passkey you set up on another device or a hardware key.
            </OnboardingTitle>
          </>
        ) :
        <Outcome tone={STEPS[step].tone} size="page" title={STEPS[step].title} description={STEPS[step].description} />}
      <div className="mt-2.5 grid w-full gap-2.5">
        {step === "start" ?
          (
            <Button size="lg" className="w-full">
              <Icon name="key" size={18} />Use my recovery key
            </Button>
          ) :
          step === "ask" ?
          (
            <Button size="lg" className="w-full">
              <Icon name="face-id" size={18} />Make a passkey and ask
            </Button>
          ) :
          step === "ready" ?
          (
            <Button size="lg" className="w-full">
              <Icon name="key" size={18} />Recover my account
            </Button>
          ) :
          step === "completed" ?
          <PasskeySignIn variant="primary" label="Sign in with your new passkey" /> :
          null}
        <Button size="lg" variant="ghost" className="w-full">Back to sign in</Button>
      </div>
    </OnboardingFrame>
  )
}
