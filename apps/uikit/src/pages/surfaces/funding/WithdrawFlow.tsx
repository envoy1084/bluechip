// Taking USDC out (`features/funding/components/WithdrawDialog.tsx`): amount and who it goes to (an address, or a name
// looked up as you type), a review of exactly what Face ID approves, then a short wait and what it did
// (`model/withdrawalOutcome.ts`'s words). Every step moves on.
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { RecipientField, type RecipientStatus } from "@bluechip/ui/bluechip/recipient-field"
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
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useEffect, useState } from "react"
import { CASH, OTHER_ADDRESS } from "../money/examples.ts"

/** Where the withdrawal is. */
export type WithdrawStep =
  | "form"
  | "badAddress"
  | "prepareFailed"
  | "prefilled"
  | "review"
  | "reviewName"
  | "reviewFirst"
  | "reviewUnknown"
  | "pending"
  | "sent"
  | "failed"

export const WITHDRAW_LEAD = "Send USDC from your account to an address or a name on Base."

/** Example: who a withdrawal goes to, by its address alone or by a name that resolved to it. */
interface Recipient {
  readonly address: string
  readonly name?: string
}

const BY_ADDRESS: Recipient = { address: OTHER_ADDRESS }
const BY_NAME: Recipient = { address: OTHER_ADDRESS, name: "bob.bchip.eth" }

// Typing settles, then the name is looked up: about this long in the example.
const LOOKUP_MS = 600

/** The field's status for what's typed, as `recipientInput` reads it; a name resolves once typing settles. */
const inputOf = (typed: string): "empty" | "address" | "notAddress" | "notName" | "name" => {
  const text = typed.trim()
  if (text === "") return "empty"
  if (/^0x[0-9a-fA-F]{40}$/.test(text)) return "address"
  if (/^0x/i.test(text)) return "notAddress"
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(text) ? "name" : "notName"
}

const PROBLEMS = {
  notAddress: "That isn't a Base address: 0x and 40 letters or digits.",
  notName: "That isn't an address or a name. Try 0x… or a name like bob.bchip.eth."
} as const

function WithdrawForm({ step, amount, onReview }: {
  readonly step: WithdrawStep
  readonly amount: number | null
  readonly onReview: (amount: number, to: Recipient) => void
}) {
  const [typed, setTyped] = useState<number | null>(amount)
  const [to, setTo] = useState(step === "badAddress" ? "0x91c4E7d2A0b3f5" : step === "form" ? "" : OTHER_ADDRESS)
  const [looked, setLooked] = useState("")

  const input = inputOf(to)
  // A bare handle is under bchip.eth: bob is bob.bchip.eth.
  const name = input === "name" ? (to.includes(".") ? to.trim() : `${to.trim()}.bchip.eth`).toLowerCase() : ""
  useEffect(() => {
    if (name === "" || looked === name) return
    const timer = setTimeout(() => setLooked(name), LOOKUP_MS)
    return () => clearTimeout(timer)
  }, [name, looked])

  const status: RecipientStatus = input === "notAddress" || input === "notName" ?
    "invalid" :
    input === "name" ?
    looked === name ? name.endsWith(".bchip.eth") ? "bluechip" : "base" : "resolving" :
    input
  const sendable = status === "address" || status === "bluechip" || status === "base"
  const ready = typed !== null && typed > 0 && typed <= CASH && sendable

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        onReview(typed, status === "address" ? { address: to.trim() } : { address: OTHER_ADDRESS, name })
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
      <RecipientField
        label="To an address or a name on Base"
        value={to}
        onValueChange={setTo}
        status={status}
        {...(name === "" ? {} : { name })}
        {...(status === "bluechip" || status === "base" ? { address: OTHER_ADDRESS } : {})}
        {...(input === "notAddress" || input === "notName" ? { problem: PROBLEMS[input] } : {})}
      />
      {step === "prepareFailed" && (
        <Alert variant="destructive">
          <AlertDescription>We couldn't prepare this withdrawal. Try again in a moment.</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={!ready}>Review withdrawal</Button>
    </form>
  )
}

function WithdrawReview({ amount, to, first, unknown, onSent, onChange }: {
  readonly amount: number
  readonly to: Recipient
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
        <OrderPreviewRow label="To" className="items-center [&>dd]:min-w-0">
          {/* The name with its face; the whole address it signs to is on hover, or shown shortened without a name. */}
          <span className="flex max-w-full min-w-0 items-center justify-end gap-2">
            <NameAvatar address={to.address} size="sm" />
            {to.name === undefined ?
              <span title={to.address} className="font-mono text-label">{shortAddress(to.address)}</span> :
              <EnsName name={to.name} address={to.address} className="font-semibold" />}
          </span>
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
        doneLabel="Sent"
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
      {/* Changing the amount or address mid-send, or once a send may have gone, would start a second withdrawal. */}
      <Button variant="ghost" disabled={busy || unknown} onClick={onChange}>Change amount or address</Button>
    </div>
  )
}

function WithdrawProgress({ amount, to, end, onDone }: {
  readonly amount: number
  readonly to: Recipient
  readonly end: "pending" | "sent" | "failed"
  readonly onDone: () => void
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
        `The USDC is at ${to.address} on Base.` :
        end === "failed" ?
        "Base turned it down. Your cash is still in your account." :
        `To ${to.address}. Confirming on Base, usually a few seconds. It carries on if you close this.`}
      actions={
        <Button variant={end === "pending" ? "ghost" : "secondary"} className="w-full" onClick={onDone}>
          {end === "pending" ? "Close" : "Done"}
        </Button>
      }
    >
      {end === "failed" ? undefined : <OutcomeLink href="#withdraw-flow">View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}

/** The dialog's body, starting at `step` and moving on as each step is used. */
export function WithdrawBody({ step: start, onDone }: { readonly step: WithdrawStep; readonly onDone?: () => void }) {
  const [step, setStep] = useState(start)
  const [amount, setAmount] = useState<number | null>(start === "form" ? null : 250)
  const [to, setTo] = useState(start === "reviewName" || start === "prefilled" ? BY_NAME : BY_ADDRESS)

  // A filled-in withdrawal (a link from the assistant or a chat) is prepared as the dialog opens; Base takes a sent
  // one in a couple of seconds.
  useEffect(() => {
    if (step !== "prefilled" && step !== "pending") return
    const timer = setTimeout(() => setStep(step === "prefilled" ? "review" : "sent"), 1600)
    return () => clearTimeout(timer)
  }, [step])

  const restart = () => {
    setStep("form")
    onDone?.()
  }

  if (step === "prefilled") {
    return (
      <div aria-busy className="grid gap-3">
        <SkeletonBlock className="h-[132px] w-full rounded-lg" />
        <SkeletonBlock className="h-12 w-full rounded-lg" />
      </div>
    )
  }
  if (
    amount !== null &&
    (step === "review" || step === "reviewName" || step === "reviewFirst" || step === "reviewUnknown")
  ) {
    return (
      <WithdrawReview
        amount={amount}
        to={to}
        first={step === "reviewFirst"}
        unknown={step === "reviewUnknown"}
        onSent={() => setStep("pending")}
        onChange={() => setStep("form")}
      />
    )
  }
  if (step === "pending" || step === "sent" || step === "failed") {
    return <WithdrawProgress amount={amount ?? 250} to={to} end={step} onDone={restart} />
  }
  return (
    <WithdrawForm
      key={step}
      step={step}
      amount={amount}
      onReview={(typed, recipient) => {
        setAmount(typed)
        setTo(recipient)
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
        <Icon name="upload" size={14} />Withdraw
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
