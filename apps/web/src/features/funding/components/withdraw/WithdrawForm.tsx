import type { Address, RequestId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import type { SigningRequest } from "@bluechip/domain/portfolio/Transfer"
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm, useStore } from "@tanstack/react-form"
import { useState } from "react"
import { parseUsdc, usdcDollars } from "../../../../lib/amounts.ts"
import { prepareWithdrawalAtom } from "../../atoms/funding.ts"
import { withdrawAddressSchema, withdrawAmountSchema } from "../../model/withdrawForm.ts"

/** Why preparing failed, in words; the server names the field or the cash left. */
const prepareProblem = (error: unknown): string => {
  const tag = (error as { readonly _tag?: string })._tag
  if (tag === "InsufficientCash") return "That's more than your cash."
  if (tag === "InvalidRequest") return "That address can't receive a withdrawal. Check it and try again."
  return "We couldn't prepare this withdrawal. Try again in a moment."
}

const messageOf = (errors: ReadonlyArray<unknown>): string | undefined =>
  errors.flatMap((error) => error === undefined ? [] : [(error as { readonly message: string }).message]).at(0)

/** The withdrawal's amount and address, checked as you type, then prepared on the server for review. */
export function WithdrawForm(
  { cash, onPrepared }: Readonly<{ cash: bigint; onPrepared: (request: SigningRequest) => void }>
) {
  const prepare = useAtomSet(prepareWithdrawalAtom, { mode: "promise" })
  const [problem, setProblem] = useState<string | null>(null)
  // One id per withdrawal being prepared: a retried request returns the same one instead of preparing another.
  const [requestId] = useState(() => crypto.randomUUID())

  const form = useForm({
    defaultValues: { amount: null as bigint | null, to: "" },
    onSubmit: ({ value }) => {
      if (value.amount === null) return
      setProblem(null)
      return prepare({
        payload: { requestId: requestId as RequestId, to: value.to.trim() as Address, amount: Usdc.make(value.amount) }
      }).then(onPrepared, (error) => setProblem(prepareProblem(error)))
    }
  })
  const { amount, to } = useStore(form.store, (state) => state.values)
  const valid = useStore(form.store, (state) => state.isValid)
  const submitting = useStore(form.store, (state) => state.isSubmitting)
  const ready = valid && amount !== null && amount > BigInt(0) && to.trim() !== ""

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
            currency="usdc"
            available={usdcDollars(cash)}
            showMax
            emptyHint={`You have ${formatMoney(usdcDollars(cash))} in cash.`}
            overAvailable="Lower the amount."
            onValueChange={(value) => field.handleChange(value === null ? null : parseUsdc(String(value)))}
          />
        )}
      </form.Field>

      <form.Field name="to" validators={{ onChange: withdrawAddressSchema }}>
        {(field) => {
          const addressProblem = messageOf(field.state.meta.errors)
          return (
            <label className="grid gap-1.5">
              <span className="text-[13.5px] font-medium">To this address on Base</span>
              <Input
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
                placeholder="0x…"
                spellCheck={false}
                autoComplete="off"
                aria-invalid={addressProblem !== undefined}
                className="font-mono"
              />
              <span className={addressProblem === undefined ? "text-caption text-g-500" : "text-caption text-loss"}>
                {addressProblem ?? "Only send to an address that accepts USDC on Base. Sends can't be undone."}
              </span>
            </label>
          )
        }}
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
