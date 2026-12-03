import type { Payment } from "@bluechip/domain/billing/Billing"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { localTimeZone } from "../../../lib/localTime.ts"
import { paymentLines } from "../model/billingText.ts"

const TONES = { pending: "pending", paid: "positive", failed: "negative" } as const

/** Every payment for a plan, newest first: what it bought, for when, what it cost and where it stands. */
export function PaymentHistory({ payments }: Readonly<{ payments: ReadonlyArray<Payment> }>) {
  const timeZone = localTimeZone()

  return (
    <section aria-labelledby="payments" className="grid gap-3">
      <h2 id="payments" className="text-title-3 font-semibold">Payments</h2>
      {payments.length === 0 ?
        (
          <p className="text-label text-g-600">
            No payments yet. Free costs nothing; a paid plan's payments show here.
          </p>
        ) :
        (
          <ul className="grid divide-y divide-g-100 rounded-lg bg-white px-4 shadow-e1">
            {paymentLines(payments, timeZone).map((line) => (
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span className="grid min-w-0 gap-0.5">
                  <b className="text-label font-semibold">{line.title}</b>
                  <span className="text-label-sm text-g-500">{line.detail}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-label font-semibold tabular-nums">{line.amount}</span>
                  <StatusPill tone={TONES[line.status]}>{line.statusText}</StatusPill>
                </span>
              </li>
            ))}
          </ul>
        )}
    </section>
  )
}
