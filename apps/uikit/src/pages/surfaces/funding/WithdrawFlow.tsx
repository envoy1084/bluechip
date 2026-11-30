// Taking USDC out (`features/funding/components/WithdrawDialog.tsx`): amount and address, a review of exactly what
// Face ID approves, then a short wait and what it did (`model/withdrawalOutcome.ts`'s words).
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { Input } from "@bluechip/ui/components/input"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { CASH, OTHER_ADDRESS } from "../money/examples.ts"

/** Where the withdrawal is. */
export type WithdrawStep =
  | "form"
  | "badAddress"
  | "prepareFailed"
  | "review"
  | "reviewFirst"
  | "pending"
  | "sent"
  | "failed"

const isAddress = (text: string) => /^0x[0-9a-fA-F]{40}$/.test(text)

function WithdrawForm({ step }: { readonly step: WithdrawStep }) {
  const [amount, setAmount] = useState<number | null>(step === "form" ? null : 250)
  const [to, setTo] = useState(step === "badAddress" ? "0x91c4E7d2A0b3f5" : step === "form" ? "" : OTHER_ADDRESS)
  const addressProblem = to !== "" && !isAddress(to.trim())
  const ready = amount !== null && amount <= CASH && isAddress(to.trim())

  return (
    <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
      <MoneyInput
        label="Amount"
        currency="usdc"
        available={CASH}
        showMax
        {...(amount === null ? {} : { defaultValue: amount })}
        emptyHint={`You have ${formatMoney(CASH)} in cash.`}
        overAvailable="Lower the amount."
        onValueChange={(value) => setAmount(value)}
      />
      <label className="grid gap-1.5">
        <span className="text-[13.5px] font-medium">To this address on Base</span>
        <Input
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={addressProblem}
          className="font-mono"
        />
        <span className={addressProblem ? "text-caption text-loss" : "text-caption text-g-500"}>
          {addressProblem ?
            "That isn't a Base address: 0x and 40 letters or digits." :
            "Only send to an address that accepts USDC on Base. Sends can't be undone."}
        </span>
      </label>
      {step === "prepareFailed" && (
        <Alert variant="destructive">
          <AlertDescription>We couldn't prepare this withdrawal. Try again in a moment.</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={!ready}>Review withdrawal</Button>
    </form>
  )
}

function WithdrawReview({ first }: { readonly first: boolean }) {
  return (
    <div className="grid gap-4">
      <OrderPreview>
        <OrderPreviewRow label="You send">{formatMoney(250)}</OrderPreviewRow>
        <OrderPreviewRow label="To" className="items-start">
          <span className="min-w-0 font-mono text-label break-all">{OTHER_ADDRESS}</span>
        </OrderPreviewRow>
        <OrderPreviewRow label="Network">Base, as USDC</OrderPreviewRow>
      </OrderPreview>
      {first && (
        <Alert variant="info">
          <AlertDescription>
            This is your account's first transaction on Base, so it also sets the account up. You only do this once.
          </AlertDescription>
        </Alert>
      )}
      <PasskeyButton
        size="lg"
        doneLabel="Sent"
        onAuthenticate={() => new Promise((resolve) => setTimeout(resolve, 1200))}
      >
        Withdraw with Face ID
      </PasskeyButton>
      <Button variant="ghost">Change amount or address</Button>
    </div>
  )
}

function WithdrawProgress({ end }: { readonly end: "pending" | "sent" | "failed" }) {
  const money = formatMoney(250)

  return (
    <Outcome
      tone={end === "sent" ? "success" : end === "failed" ? "failure" : "pending"}
      title={end === "sent"
        ? `${money} sent`
        : end === "failed"
        ? "Your withdrawal didn't go through"
        : `Sending ${money}`}
      description={end === "sent" ?
        `The USDC is at ${OTHER_ADDRESS} on Base.` :
        end === "failed" ?
        "Base didn't take it. Your cash is still in your account." :
        `To ${OTHER_ADDRESS}. Base confirms it in a couple of seconds. It carries on if you close this.`}
      actions={
        <Button variant={end === "pending" ? "ghost" : "secondary"} className="w-full">
          {end === "pending" ? "Close" : "Done"}
        </Button>
      }
    >
      {end === "failed" ? undefined : <OutcomeLink href="#withdraw-flow">View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}

/** The dialog's body at one step. */
export function WithdrawBody({ step }: { readonly step: WithdrawStep }) {
  if (step === "review" || step === "reviewFirst") return <WithdrawReview first={step === "reviewFirst"} />
  if (step === "pending" || step === "sent" || step === "failed") return <WithdrawProgress end={step} />
  return <WithdrawForm step={step} />
}

/** The same body in the real dialog, opened from a button. */
export function WithdrawDialog({ step }: { readonly step: WithdrawStep }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        Open it as the dialog
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw cash</DialogTitle>
            <DialogDescription>Send USDC from your account to an address on Base.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid content-start gap-4">
            <WithdrawBody step={step} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  )
}
