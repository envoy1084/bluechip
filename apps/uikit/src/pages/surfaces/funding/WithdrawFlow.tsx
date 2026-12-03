// Taking USDC out (`features/funding/components/WithdrawDialog.tsx`): amount and address, a review of exactly what
// Face ID approves, then a short wait and what it did (`model/withdrawalOutcome.ts`'s words). Every step moves on.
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
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useEffect, useState } from "react"
import { CASH, OTHER_ADDRESS } from "../money/examples.ts"

/** Where the withdrawal is. */
export type WithdrawStep =
  | "form"
  | "badAddress"
  | "prepareFailed"
  | "review"
  | "reviewFirst"
  | "reviewUnknown"
  | "pending"
  | "sent"
  | "failed"

export const WITHDRAW_LEAD = "Send USDC from your account to an address on Base."

const isAddress = (text: string) => /^0x[0-9a-fA-F]{40}$/.test(text)

function WithdrawForm({ step, amount, onReview }: {
  readonly step: WithdrawStep
  readonly amount: number | null
  readonly onReview: (amount: number) => void
}) {
  const [typed, setTyped] = useState<number | null>(amount)
  const [to, setTo] = useState(step === "badAddress" ? "0x91c4E7d2A0b3f5" : step === "form" ? "" : OTHER_ADDRESS)
  const addressProblem = to !== "" && !isAddress(to.trim())
  const ready = typed !== null && typed > 0 && typed <= CASH && isAddress(to.trim())

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) onReview(typed)
      }}
    >
      <MoneyInput
        label="Amount"
        currency="usdc"
        available={CASH}
        showMax
        {...(typed === null ? {} : { defaultValue: typed })}
        emptyHint={`You have ${formatMoney(CASH)} in cash.`}
        overAvailable="Lower the amount."
        onValueChange={setTyped}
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

function WithdrawReview({ amount, first, unknown, onSent, onChange }: {
  readonly amount: number
  readonly first: boolean
  /** No answer came after Face ID: whether it was sent isn't known yet, so it can't be changed. */
  readonly unknown: boolean
  readonly onSent: () => void
  readonly onChange: () => void
}) {
  const [busy, setBusy] = useState(false)

  return (
    <div className="grid gap-4">
      <OrderPreview>
        <OrderPreviewRow label="You send">{formatMoney(amount)}</OrderPreviewRow>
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
      {unknown && (
        <Alert variant="warning">
          <AlertDescription>
            We didn't hear back after Face ID, so we can't tell yet whether the withdrawal went through. Check Activity
            before you try again.
          </AlertDescription>
        </Alert>
      )}
      <PasskeyButton
        size="lg"
        doneLabel="Approved"
        errorMessage={null}
        onAuthenticate={() => {
          setBusy(true)
          return new Promise<void>((resolve) => setTimeout(resolve, 900)).then(() => {
            setTimeout(onSent, 500)
          })
        }}
      >
        Withdraw with Face ID
      </PasskeyButton>
      <Button variant="ghost" disabled={busy || unknown} onClick={onChange}>Change amount or address</Button>
    </div>
  )
}

function WithdrawProgress({ amount, end, onDone, onRetry }: {
  readonly amount: number
  readonly end: "pending" | "sent" | "failed"
  readonly onDone: () => void
  readonly onRetry: () => void
}) {
  const money = formatMoney(amount)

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
        "Base turned it down. Your cash is still in your account." :
        `To ${OTHER_ADDRESS}. Base confirms it in a couple of seconds. It carries on if you close this.`}
      actions={end === "failed" ?
        (
          <Button className="w-full" onClick={onRetry}>
            <Icon name="refresh" size={16} />Try again
          </Button>
        ) :
        (
          <Button variant={end === "pending" ? "ghost" : "secondary"} className="w-full" onClick={onDone}>
            {end === "pending" ? "Close" : "Done"}
          </Button>
        )}
    >
      {end === "failed" ? undefined : <OutcomeLink href="#withdraw-flow">View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}

/** The dialog's body, starting at `step` and moving on as each step is used. */
export function WithdrawBody({ step: start, onDone }: { readonly step: WithdrawStep; readonly onDone?: () => void }) {
  const [step, setStep] = useState(start)
  const [amount, setAmount] = useState<number | null>(start === "form" ? null : 250)

  // Base takes a sent withdrawal in a couple of seconds.
  useEffect(() => {
    if (step !== "pending") return
    const timer = setTimeout(() => setStep("sent"), 1600)
    return () => clearTimeout(timer)
  }, [step])

  const restart = () => {
    setStep("form")
    onDone?.()
  }

  if (amount !== null && (step === "review" || step === "reviewFirst" || step === "reviewUnknown")) {
    return (
      <WithdrawReview
        amount={amount}
        first={step === "reviewFirst"}
        unknown={step === "reviewUnknown"}
        onSent={() => setStep("pending")}
        onChange={() => setStep("form")}
      />
    )
  }
  if (step === "pending" || step === "sent" || step === "failed") {
    return <WithdrawProgress amount={amount ?? 250} end={step} onDone={restart} onRetry={() => setStep("review")} />
  }
  return (
    <WithdrawForm
      key={step}
      step={step}
      amount={amount}
      onReview={(typed) => {
        setAmount(typed)
        setStep("review")
      }}
    />
  )
}

/** Withdraw, opening the real dialog. */
export function WithdrawButton({ disabled = false, variant = "secondary" }: {
  readonly disabled?: boolean
  readonly variant?: "secondary" | "ghost"
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        <Icon name="face-id" size={14} />Withdraw
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw cash</DialogTitle>
            <DialogDescription>{WITHDRAW_LEAD}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid content-start gap-4">
            <WithdrawBody step="form" onDone={() => setOpen(false)} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  )
}
