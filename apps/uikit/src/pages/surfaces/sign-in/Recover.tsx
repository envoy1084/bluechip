// The recovery page's steps (`features/recover/screens/RecoverScreen.tsx`, words in `model/recoverText.ts`): sign in
// with the recovery key, ask, wait out the 48 hours, then recover. Face ID and the dates are examples.
import { Outcome, type OutcomeTone } from "@bluechip/ui/bluechip/outcome"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { useState } from "react"
import { faceId } from "../account-frames/faceId.ts"
import { OnboardingTitle, PasskeySignIn } from "./Parts.tsx"

export type RecoverStep = "start" | "ask" | "cancelled" | "asking" | "waiting" | "ready" | "recovering" | "completed"

interface StepText {
  readonly tone: OutcomeTone
  readonly title: string
  readonly description: string
}

const ASK =
  "Make a new passkey on this device, then touch your recovery key. Your passkeys are replaced 48 hours later, unless the account's owner cancels."

const STEPS: Readonly<Record<Exclude<RecoverStep, "start">, StepText>> = {
  ask: { tone: "neutral", title: "Ask for a recovery", description: ASK },
  cancelled: { tone: "neutral", title: "The last recovery was cancelled", description: ASK },
  asking: { tone: "pending", title: "Asking for the recovery", description: "Base takes it in a few seconds." },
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
  recovering: { tone: "pending", title: "Recovering your account", description: "Base takes it in a few seconds." },
  completed: {
    tone: "success",
    title: "Your account is yours again",
    description: "This device's new passkey owns your account and the old passkeys were removed."
  }
}

/** Where a recovery stands, with the one thing to do next and the way back to sign in. */
export function RecoverSteps(
  { step: initial, problem }: Readonly<{ step: RecoverStep; problem?: string }>
) {
  const [step, setStep] = useState(initial)
  const [busy, setBusy] = useState(false)

  const run = (next: RecoverStep) => {
    setBusy(true)
    void faceId().then(() => {
      setBusy(false)
      setStep(next)
    })
  }

  return (
    <div className="grid w-full justify-items-center gap-3.5 text-center">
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

      {problem === undefined ? null : (
        <Alert variant="warning" className="w-full text-left">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}

      <div className="mt-2.5 grid w-full gap-2.5">
        {step === "start" ?
          (
            <Button size="lg" className="w-full" loading={busy} onClick={() => run("ask")}>
              <Icon name="key" size={18} />Use my recovery key
            </Button>
          ) :
          step === "ask" || step === "cancelled" ?
          (
            <Button size="lg" className="w-full" loading={busy} onClick={() => run("waiting")}>
              <Icon name="face-id" size={18} />Make a passkey and ask
            </Button>
          ) :
          step === "ready" ?
          (
            <Button size="lg" className="w-full" loading={busy} onClick={() => run("completed")}>
              <Icon name="key" size={18} />Recover my account
            </Button>
          ) :
          step === "completed" ?
          <PasskeySignIn variant="primary" label="Sign in with your new passkey" /> :
          null}
        <Button size="lg" variant="ghost" className="w-full" onClick={() => setStep("start")}>
          Back to sign in
        </Button>
      </div>
    </div>
  )
}
