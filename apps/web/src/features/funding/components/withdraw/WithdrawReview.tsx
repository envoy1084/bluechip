import type { SigningRequest, Transfer } from "@bluechip/domain/portfolio/Transfer"
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { usdcDollars } from "../../../../lib/amounts.ts"
import { track } from "../../../../lib/analytics.ts"
import { type ConfirmProblem, confirmProblem } from "../../../../lib/confirmProblem.ts"
import { nameAvatarUrl } from "../../../../lib/nameAvatar.ts"
import { confirmWithdrawalAtom } from "../../atoms/funding.ts"

/**
 * Exactly what Face ID approves: the amount, the name it was sent to and every character of the address it resolved
 * to, and that a first send sets up the account.
 */
export function WithdrawReview(
  { request, onBack, onSent }: Readonly<{
    request: SigningRequest
    onBack: () => void
    onSent: (transfer: Transfer) => void
  }>
) {
  const confirm = useAtomSet(confirmWithdrawalAtom, { mode: "promise" })
  const [problem, setProblem] = useState<ConfirmProblem | null>(null)
  const [busy, setBusy] = useState(false)
  const { amount, to, toName } = request.withdrawal

  return (
    <div className="grid gap-4">
      <OrderPreview>
        <OrderPreviewRow label="You send">{formatMoney(usdcDollars(amount))}</OrderPreviewRow>
        <OrderPreviewRow label="To" className="items-center [&>dd]:min-w-0">
          {/* The name with its face; the whole address it signs to is on hover, or shown shortened without a name. */}
          <span className="flex max-w-full min-w-0 items-center justify-end gap-2">
            <NameAvatar address={to} src={nameAvatarUrl(toName)} size="sm" />
            {toName === null ?
              <span title={to} className="font-mono text-label">{shortAddress(to)}</span> :
              <EnsName name={toName} address={to} className="font-semibold" />}
          </span>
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

      {problem === null ? null : problem.outcome === "cancelled" ?
        <output className="block text-label text-g-600">{problem.text}</output> :
        (
          <Alert variant={problem.outcome === "unknown" ? "warning" : "destructive"}>
            <AlertDescription>{problem.text}</AlertDescription>
          </Alert>
        )}

      <PasskeyButton
        size="lg"
        doneLabel="Sent"
        errorMessage={null}
        onAuthenticate={() => {
          setProblem(null)
          setBusy(true)
          return confirm({ id: request.id, options: request.options }).then(onSent, (error: unknown) => {
            const failed = confirmProblem(error, { what: "The withdrawal", nothing: "Your cash is where it was." })
            if (failed.outcome === "unknown") track({ _tag: "confirm_outcome_unknown", flow: "withdrawal" })
            setProblem(failed)
            throw error
          }).finally(() => setBusy(false))
        }}
      >
        Withdraw with Face ID
      </PasskeyButton>
      {/* Changing the amount or address mid-send, or once a send may have gone, would start a second withdrawal. */}
      <Button variant="ghost" disabled={busy || problem?.outcome === "unknown"} onClick={onBack}>
        Change amount or address
      </Button>
    </div>
  )
}
