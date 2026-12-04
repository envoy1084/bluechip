import type { Billing, Checkout, PaidPlan } from "@bluechip/domain/billing/Billing"
import type { RequestId } from "@bluechip/domain/Ids"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertAction, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { cn } from "@bluechip/ui/lib/cn"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { cashDialogAtom } from "../../../atoms/cashDialog.ts"
import { type Landing, SignedChangeDialog } from "../../../components/SignedChangeDialog.tsx"
import { track } from "../../../lib/analytics.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import {
  dollarsText,
  feeBpsOf,
  feeRateText,
  monthlyPriceOf,
  PLAN_NAMES,
  PLAN_PITCHES,
  planTitle,
  priceOf
} from "../../../lib/planOffers.ts"
import { checkoutAtom, payAtom } from "../atoms/billing.ts"
import { checkoutProblem, checkoutRows, planChoice } from "../model/billingText.ts"

/** Where a sent payment stands, from your payments as the live `plan` changes refetch them. */
const landingOf = (billing: Billing, paymentId: string | undefined): Landing | undefined => {
  if (paymentId === undefined) return undefined
  const status = billing.payments.find((payment) => payment.id === paymentId)?.status ?? "pending"
  return status === "paid" ? "landed" : status === "failed" ? "failed" : "pending"
}

/**
 * Changing your plan, in a dialog the plan page's Change plan opens: the month or year toggle and the three plans, each
 * with its price, fee and what choosing it does for you (upgrade now, renew after yours, switch when yours ends). A
 * choice is priced by the server and shown in full (price, credit, what you pay, from and until) before Face ID, then
 * pending until its payment lands. Too little cash says so, with the way to add some.
 */
export function ChangePlanDialog(
  { billing, open, onOpenChange }: Readonly<{ billing: Billing; open: boolean; onOpenChange: (open: boolean) => void }>
) {
  const timeZone = localTimeZone()
  const prepare = useAtomSet(checkoutAtom, { mode: "promise" })
  const pay = useAtomSet(payAtom, { mode: "promise" })
  const openCash = useAtomSet(cashDialogAtom)
  const [period, setPeriod] = useState<BillingPeriod>("month")
  const [preparing, setPreparing] = useState<PaidPlan | null>(null)
  // The purchase prepared, and when: its figures say "Now" for a plan that starts as it's paid.
  const [prepared, setPrepared] = useState<{ readonly checkout: Checkout; readonly at: Date } | null>(null)
  const [problem, setProblem] = useState<ReturnType<typeof checkoutProblem> | null>(null)
  const [paymentId, setPaymentId] = useState<string | undefined>(undefined)

  const choose = async (plan: PaidPlan) => {
    setProblem(null)
    setPreparing(plan)
    try {
      const checkout = await prepare({
        payload: { requestId: crypto.randomUUID() as RequestId, plan, period }
      })
      track({ _tag: "checkout_started", plan, period })
      setPaymentId(undefined)
      // The payment's own dialog takes over from the plans.
      onOpenChange(false)
      setPrepared({ checkout, at: new Date() })
    } catch (error) {
      setProblem(checkoutProblem(error))
    } finally {
      setPreparing(null)
    }
  }

  const checkout = prepared?.checkout ?? null
  const title = checkout === null ? "" : planTitle(checkout.plan)
  const startsLater = prepared !== null &&
    prepared.checkout.from.epochMilliseconds > prepared.at.getTime() + 60_000
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setProblem(null)
          onOpenChange(next)
        }}
      >
        <DialogContent className="max-w-[540px]">
          <DialogHeader>
            <DialogTitle>Change plan</DialogTitle>
            <DialogDescription>
              A larger plan starts now, with what's left of yours credited. A smaller one starts when yours ends.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid content-start gap-4">
            <Tabs
              variant="segmented"
              value={period}
              onValueChange={(value) => setPeriod(value as BillingPeriod)}
              className="w-auto justify-self-start"
            >
              <TabsList aria-label="Pay by">
                <TabsTab value="month">Monthly</TabsTab>
                <TabsTab value="year">Yearly, two months free</TabsTab>
              </TabsList>
            </Tabs>

            {problem === null ? null : (
              <Alert variant={problem.addCash ? "warning" : "destructive"}>
                <AlertDescription>{problem.text}</AlertDescription>
                {problem.addCash ?
                  (
                    <AlertAction>
                      <Button size="sm" variant="secondary" onClick={() => openCash("add")}>Add cash</Button>
                    </AlertAction>
                  ) :
                  null}
              </Alert>
            )}

            <ul aria-label="Plans" className="grid gap-2.5">
              {PLAN_NAMES.map((plan) => {
                const price = priceOf(plan, period)
                const choice = planChoice(plan, billing, period, timeZone)
                const current = billing.plan === plan
                const badge = current ? "Your plan" : billing.next?.plan === plan ? "Next" : null
                return (
                  <li
                    key={plan}
                    aria-label={planTitle(plan)}
                    className={cn(
                      "grid gap-3 rounded-lg bg-white p-4 shadow-e1",
                      current && "shadow-[inset_0_0_0_1.5px_var(--color-blue)]"
                    )}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="flex items-center gap-2">
                        <b className="text-body font-semibold">{planTitle(plan)}</b>
                        {badge === null
                          ? null
                          : <StatusPill tone={current ? "pending" : "neutral"}>{badge}</StatusPill>}
                      </span>
                      <span className="text-label text-g-600 tabular-nums">
                        <b className="text-body font-semibold text-ink">
                          {price === null ? "Free" : dollarsText(price)}
                        </b>
                        {price === null ? null : ` a ${period}`}, {feeRateText(feeBpsOf(plan))} a trade
                      </span>
                    </div>
                    <p className="text-label-sm text-pretty text-g-500">
                      {PLAN_PITCHES[plan]}
                      {price !== null && period === "year" ?
                        ` ${dollarsText(monthlyPriceOf(plan, period))} a month, paid for the year.` :
                        ""}
                    </p>
                    {choice._tag === "Buy" ?
                      (
                        <Button
                          // A long choice ("Switch to Plus when Pro ends") wraps rather than spill out on a phone.
                          className="h-auto min-h-[38px] w-full py-2 text-balance whitespace-normal sm:w-auto sm:justify-self-end"
                          size="sm"
                          variant={current ? "secondary" : "primary"}
                          loading={preparing === choice.plan}
                          disabled={preparing !== null}
                          onClick={() => void choose(choice.plan)}
                        >
                          {choice.label}
                        </Button>
                      ) :
                      choice._tag === "Note" ?
                      <p className="text-label-sm text-g-600">{choice.text}</p> :
                      null}
                  </li>
                )
              })}
            </ul>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <SignedChangeDialog
        open={prepared !== null}
        onClose={() => setPrepared(null)}
        landing={landingOf(billing, paymentId)}
        send={async () => {
          if (checkout === null) return
          const payment = await pay(checkout)
          setPaymentId(payment.id)
        }}
        words={{
          title: `Pay for ${title}`,
          description: prepared === null ? null : (
            <span className="mt-1 grid gap-2">
              <span className="grid divide-y divide-ink/6 rounded-[12px] px-3 surface-well">
                {checkoutRows(prepared.checkout, prepared.at, timeZone).map(([label, value]) => (
                  <span key={label} className="flex justify-between gap-3 py-2 text-[13.5px]">
                    <span className="text-g-500">{label}</span>
                    <span className="font-semibold text-ink tabular-nums">{value}</span>
                  </span>
                ))}
              </span>
              <span className="block text-label-sm">
                Paid in USDC from your account to bluechip, with sponsored gas. It doesn't renew by itself.
              </span>
            </span>
          ),
          action: "Pay with Face ID",
          keep: "Not now",
          pending: "Paying",
          done: `${title} is paid for`,
          doneDescription: startsLater ?
            "It starts when your current plan ends." :
            `Your plan is ${title} now, with its fee and limits.`,
          failed: "The payment didn't go through"
        }}
      />
    </>
  )
}
