import { InsufficientCash, InvalidRequest } from "@bluechip/domain/Errors"
import { Usdc } from "@bluechip/domain/market/Units"
import type { SigningRequest, Transfer } from "@bluechip/domain/portfolio/Transfer"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtom, useAtomSet } from "@effect/atom-react/Hooks"
import { useEffect, useState } from "react"
import { withdrawPrefillAtom } from "../../../atoms/cashDialog.ts"
import { prepareWithdrawalAtom } from "../atoms/funding.ts"
import { WithdrawForm } from "./withdraw/WithdrawForm.tsx"
import { WithdrawProgress } from "./withdraw/WithdrawProgress.tsx"
import { WithdrawReview } from "./withdraw/WithdrawReview.tsx"

/** Why a filled-in withdrawal opened as the form, not the review. */
const prefillProblem = (error: unknown): string => {
  if (error instanceof InsufficientCash) return "That's more than your cash. Lower the amount, then review it."
  if (error instanceof InvalidRequest && error.problem === "notAllowed") {
    return "Check who it goes to before you send. Tick the box if you know it receives on Base."
  }
  if (error instanceof InvalidRequest) return "That name or address can't receive a withdrawal. Check it."
  return "We couldn't prepare this withdrawal. Check it and try again."
}

type Filled = { readonly to: string; readonly amount: bigint | null }

type Step =
  | { readonly _tag: "Form"; readonly initial?: Filled; readonly problem?: string }
  | { readonly _tag: "Review"; readonly request: SigningRequest }
  | { readonly _tag: "Sent"; readonly transfer: Transfer }

/**
 * Takes USDC out to any address or name on Base: amount and who it goes to, a review of exactly what Face ID approves
 * (and that the first withdrawal also sets up the account), then a short wait and what it did. Opened filled in (a
 * link from the assistant or a chat), it goes straight to the review (with only who it goes to, the form); when that can't be prepared (an Ethereum-only
 * name to confirm, too little cash), the form opens filled in and says why.
 */
export function WithdrawDialog(
  { cash, open, onOpenChange }: Readonly<{ cash: bigint; open: boolean; onOpenChange: (open: boolean) => void }>
) {
  const [step, setStep] = useState<Step>({ _tag: "Form" })
  const [prefill, setPrefill] = useAtom(withdrawPrefillAtom)
  const prepare = useAtomSet(prepareWithdrawalAtom, { mode: "promise" })
  const close = (next: boolean) => {
    onOpenChange(next)
    if (next) return
    setStep({ _tag: "Form" })
    setPrefill(null)
  }

  // A filled-in withdrawal is prepared as soon as the dialog opens with it: the review, or the form saying why not.
  // Who it goes to alone (a profile's Send money) only fills in the form, until the dialog closes.
  const recipientOnly = prefill !== null && prefill.amount === null ? { to: prefill.to, amount: null } : undefined
  const preparing = open && prefill !== null && prefill.amount !== null
  useEffect(() => {
    if (!open || prefill === null || prefill.amount === null) return
    const { requestId, to, amount } = prefill
    const filled = { to, amount }
    void prepare({ payload: { requestId, to, amount: Usdc.make(amount) } }).then(
      (request) => setStep({ _tag: "Review", request }),
      (error: unknown) => setStep({ _tag: "Form", initial: filled, problem: prefillProblem(error) })
    ).finally(() => setPrefill(null))
  }, [open, prefill, setPrefill, prepare])

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdraw cash</DialogTitle>
          <DialogDescription>Send USDC from your account to an address or a name on Base.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid content-start gap-4">
          {step._tag === "Form" && !preparing && (
            <WithdrawForm
              cash={cash}
              initial={step.initial ?? recipientOnly}
              problem={step.problem ?? null}
              onPrepared={(request) => setStep({ _tag: "Review", request })}
            />
          )}
          {preparing && (
            <div aria-busy className="grid gap-3">
              <SkeletonBlock className="h-[132px] w-full rounded-lg" />
              <SkeletonBlock className="h-12 w-full rounded-lg" />
            </div>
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
