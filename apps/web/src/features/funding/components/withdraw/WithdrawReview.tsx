import type { SigningRequest, Transfer } from "@bluechip/domain/portfolio/Transfer"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { usdcDollars } from "../../../../lib/amounts.ts"
import { type PasskeyProblem, passkeyProblem } from "../../../../lib/passkeyProblem.ts"
import { confirmWithdrawalAtom } from "../../atoms/funding.ts"

/** Exactly what Face ID approves: the amount, every character of the address, and that a first send sets up the account. */
export function WithdrawReview(
  { request, onBack, onSent }: Readonly<{
    request: SigningRequest
    onBack: () => void
    onSent: (transfer: Transfer) => void
  }>
) {
  const confirm = useAtomSet(confirmWithdrawalAtom, { mode: "promise" })
  const [problem, setProblem] = useState<PasskeyProblem | null>(null)
  const { amount, to } = request.withdrawal

  return (
    <div className="grid gap-4">
      <OrderPreview>
        <OrderPreviewRow label="You send">{formatMoney(usdcDollars(amount))}</OrderPreviewRow>
        <OrderPreviewRow label="To" className="items-start">
          {/* Every character, before a send that can't be undone. */}
          <span className="min-w-0 font-mono text-label break-all">{to}</span>
        </OrderPreviewRow>
        <OrderPreviewRow label="Network">Base, as USDC</OrderPreviewRow>
      </OrderPreview>

      {request.deploysAccount && (
        <Alert variant="info">
          <AlertDescription>
            This is your account's first transaction on Base, so it also sets the account up. You only do this once.
          </AlertDescription>
        </Alert>
      )}

      {problem === null ? null : problem.cancelled ?
        <output className="block text-label text-g-600">{problem.text}</output> :
        (
          <Alert variant="destructive">
            <AlertDescription>{problem.text}</AlertDescription>
          </Alert>
        )}

      <PasskeyButton
        size="lg"
        doneLabel="Sent"
        onAuthenticate={() => {
          setProblem(null)
          return confirm({ id: request.id, options: request.options }).then(onSent, (error: unknown) => {
            setProblem(passkeyProblem(error, "Your cash is where it was."))
            throw error
          })
        }}
      >
        Withdraw with Face ID
      </PasskeyButton>
      <Button variant="ghost" onClick={onBack}>Change amount or address</Button>
    </div>
  )
}
