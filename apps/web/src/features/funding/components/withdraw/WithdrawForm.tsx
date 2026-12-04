import type { RequestId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import type { SigningRequest } from "@bluechip/domain/portfolio/Transfer"
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { RecipientField } from "@bluechip/ui/bluechip/recipient-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm, useStore } from "@tanstack/react-form"
import { useState } from "react"
import { parseUsdc, usdcDollars } from "../../../../lib/amounts.ts"
import { nameAvatarUrl } from "../../../../lib/nameAvatar.ts"
import { prepareWithdrawalAtom } from "../../atoms/funding.ts"
import { useRecipient } from "../../hooks/useRecipient.ts"
import { withdrawAmountSchema, withdrawRecipientSchema } from "../../model/withdrawForm.ts"

/** Why preparing failed, in words; the server names the field or the cash left. */
const prepareProblem = (error: unknown): string => {
  const tag = (error as { readonly _tag?: string })._tag
  if (tag === "InsufficientCash") return "That's more than your cash."
  if (tag === "InvalidRequest") return "That address or name can't receive a withdrawal. Check it and try again."
  return "We couldn't prepare this withdrawal. Try again in a moment."
}

const messageOf = (errors: ReadonlyArray<unknown>): string | undefined =>
  errors.flatMap((error) => error === undefined ? [] : [(error as { readonly message: string }).message]).at(0)

/**
 * The withdrawal's amount and who it goes to (an address, or a name looked up as you type), checked as you type,
 * then prepared on the server for review. `initial` fills it in (a link from the assistant or a chat).
 */
export function WithdrawForm(
  { cash, initial, problem: initialProblem = null, onPrepared }: Readonly<{
    cash: bigint
    initial?: { readonly to: string; readonly amount: bigint | null } | undefined
    /** Why the filled-in withdrawal couldn't be prepared straight away. */
    problem?: string | null
    onPrepared: (request: SigningRequest) => void
  }>
) {
  const prepare = useAtomSet(prepareWithdrawalAtom, { mode: "promise" })
  const [problem, setProblem] = useState<string | null>(initialProblem)
  const [acknowledged, setAcknowledged] = useState(false)
  // One id per withdrawal being prepared: a retried request returns the same one instead of preparing another.
  const [requestId] = useState(() => crypto.randomUUID())

  const form = useForm({
    defaultValues: { amount: initial?.amount ?? null as bigint | null, to: initial?.to ?? "" },
    onSubmit: ({ value }) => {
      if (value.amount === null) return
      setProblem(null)
      return prepare({
        payload: {
          requestId: requestId as RequestId,
          to: value.to.trim(),
          amount: Usdc.make(value.amount),
          ...(recipient.status === "ethereumOnly" ? { acknowledged } : {})
        }
      }).then(onPrepared, (error) => setProblem(prepareProblem(error)))
    }
  })
  const { amount, to } = useStore(form.store, (state) => state.values)
  const valid = useStore(form.store, (state) => state.isValid)
  const submitting = useStore(form.store, (state) => state.isSubmitting)
  const recipient = useRecipient(to, acknowledged)
  const ready = valid && amount !== null && amount > BigInt(0) && recipient.sendable

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="amount" validators={{ onChange: withdrawAmountSchema(cash) }}>
        {(field) => (
          <MoneyInput
            label="Amount"
            {...(initial?.amount == null ? {} : { defaultValue: usdcDollars(initial.amount) })}
            currency="usdc"
            available={usdcDollars(cash)}
            showMax
            emptyHint={`You have ${formatMoney(usdcDollars(cash))} in cash.`}
            overAvailable="Lower the amount."
            onValueChange={(value) => field.handleChange(value === null ? null : parseUsdc(String(value)))}
          />
        )}
      </form.Field>

      <form.Field name="to" validators={{ onChange: withdrawRecipientSchema }}>
        {(field) => (
          <RecipientField
            label="To an address or a name on Base"
            value={field.state.value}
            onValueChange={(value) => {
              field.handleChange(value)
              setAcknowledged(false)
            }}
            onBlur={field.handleBlur}
            status={recipient.status}
            {...(recipient.name === undefined ? {} : { name: recipient.name })}
            {...(recipient.address === undefined ? {} : { address: recipient.address })}
            avatar={nameAvatarUrl(recipient.name)}
            problem={messageOf(field.state.meta.errors)}
            acknowledged={acknowledged}
            onAcknowledgedChange={setAcknowledged}
          />
        )}
      </form.Field>

      {problem !== null && (
        <Alert variant="destructive">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" size="lg" disabled={!ready} loading={submitting}>Review withdrawal</Button>
    </form>
  )
}
