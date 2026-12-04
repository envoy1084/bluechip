import type { Billing, Checkout, PaidPlan } from "@bluechip/domain/billing/Billing"
import type { RequestId } from "@bluechip/domain/Ids"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { Alert, AlertAction, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { cashDialogAtom } from "../../../atoms/cashDialog.ts"
import { type Landing, SignedChangeDialog } from "../../../components/SignedChangeDialog.tsx"
import { usdcDollars } from "../../../lib/amounts.ts"
import { track } from "../../../lib/analytics.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import {
  dollarsText,
  feeBpsOf,
  feeRateText,
  monthlyPriceOf,
  PLAN_NAMES,
  PLAN_PITCHES,
  planHighlights,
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
 * The three plans with the month or year toggle, each with what choosing it does for you (upgrade now, renew after
 * yours, switch when yours ends), and the purchase: priced by the server, shown in full (price, credit, what you pay,
 * from and until) before Face ID, then pending until its payment lands. Too little cash says so, with the way to add
 * some.
 */
export function PlanChoices({ billing }: Readonly<{ billing: Billing }>) {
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
    <section aria-labelledby="plan-choices" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plan-choices" className="text-title-3 font-semibold">Plans</h2>
        <Tabs
          variant="segmented"
          value={period}
          onValueChange={(value) => setPeriod(value as BillingPeriod)}
          className="w-auto"
        >
          <TabsList aria-label="Pay by">
            <TabsTab value="month">Monthly</TabsTab>
            <TabsTab value="year">Yearly, two months free</TabsTab>
          </TabsList>
        </Tabs>
      </div>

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

      <div className="grid gap-4 lg:grid-cols-3">
        {PLAN_NAMES.map((plan) => {
          const price = priceOf(plan, period)
          const choice = planChoice(plan, billing, period, timeZone)
          const next = billing.next?.plan === plan
          return (
            <PlanOption
              key={plan}
              name={planTitle(plan)}
              pitch={PLAN_PITCHES[plan]}
              price={price === null ? null : usdcDollars(price)}
              per={`a ${period}`}
              {...(price !== null && period === "year" ?
                { priceNote: `${dollarsText(monthlyPriceOf(plan, period))} a month, paid for the year` } :
                {})}
              feeRate={feeRateText(feeBpsOf(plan))}
              includes={planHighlights(plan)}
              featured={billing.plan === plan}
              {...(billing.plan === plan ? { badge: "Your plan" } : next ? { badge: "Next" } : {})}
              {...(choice._tag === "Note" ? { note: choice.text } : {})}
              {...(choice._tag === "Buy" ?
                {
                  action: (
                    <Button
                      // A long choice ("Switch to Plus when Pro ends") wraps in a narrow column rather than spill out.
                      className="h-auto min-h-[38px] w-full py-2 text-balance whitespace-normal"
                      variant={billing.plan === plan ? "secondary" : "primary"}
                      loading={preparing === choice.plan}
                      disabled={preparing !== null}
                      onClick={() => void choose(choice.plan)}
                    >
                      {choice.label}
                    </Button>
                  )
                } :
                {})}
            />
          )
        })}
      </div>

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
    </section>
  )
}
