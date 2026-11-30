import type { SigningRequest, Transfer } from "@bluechip/domain/portfolio/Transfer"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { useState } from "react"
import { WithdrawForm } from "./withdraw/WithdrawForm.tsx"
import { WithdrawProgress } from "./withdraw/WithdrawProgress.tsx"
import { WithdrawReview } from "./withdraw/WithdrawReview.tsx"

type Step =
  | { readonly _tag: "Form" }
  | { readonly _tag: "Review"; readonly request: SigningRequest }
  | { readonly _tag: "Sent"; readonly transfer: Transfer }

/**
 * Takes USDC out to any address on Base: amount and address, a review of exactly what Face ID approves (and that the
 * first withdrawal also sets up the account), then a short wait and what it did.
 */
export function WithdrawDialog(
  { cash, open, onOpenChange }: Readonly<{ cash: bigint; open: boolean; onOpenChange: (open: boolean) => void }>
) {
  const [step, setStep] = useState<Step>({ _tag: "Form" })
  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) setStep({ _tag: "Form" })
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdraw cash</DialogTitle>
          <DialogDescription>Send USDC from your account to an address on Base.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid content-start gap-4">
          {step._tag === "Form" && (
            <WithdrawForm
              cash={cash}
              onPrepared={(request) => setStep({ _tag: "Review", request })}
            />
          )}
          {step._tag === "Review" && (
            <WithdrawReview
              request={step.request}
              onBack={() => setStep({ _tag: "Form" })}
              onSent={(transfer) => setStep({ _tag: "Sent", transfer })}
            />
          )}
          {step._tag === "Sent" && <WithdrawProgress transfer={step.transfer} onDone={() => close(false)} />}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
