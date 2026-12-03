// The panel's billing group, on the Plan tab: the plan paid for and how long it has left, Plus queued after Pro, how
// the next payment sent ends, and the newest payment pending, paid or failed.
import type { PlanName } from "@bluechip/domain/plans/Plan"
import { useState } from "react"
import { billingOf, type PaymentOutcome } from "../../world/billing.ts"
import { queuePlus, setPaymentOutcome, setPlan, settleNewest } from "../actions/billing.ts"
import { Act, Group, Row, Segmented, usePreview } from "../controls.tsx"

const DAYS = [
  { value: "30", label: "A month" },
  { value: "7", label: "A week" },
  { value: "1", label: "A day" }
] as const

export function BillingGroup() {
  const store = usePreview()
  const { billing } = store.world.plan
  // The panel's opening time places the plan, as the Plan tab's meters.
  const [now] = useState(Date.now)
  const view = billingOf(billing, now)
  const [days, setDays] = useState<(typeof DAYS)[number]["value"]>("30")
  const newest = view.payments[0]

  return (
    <Group
      title="Billing"
      hint={`On ${view.plan}${view.next === null ? "" : `, then ${view.next.plan}`}. Limits and the fee follow it.`}
    >
      <Row label="Plan">
        <Segmented<PlanName>
          value={view.plan}
          options={[
            { value: "free", label: "Free" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" }
          ]}
          onChange={(plan) => store.act(setPlan(plan, Number(days)))}
        />
      </Row>
      <Row label="Left on it">
        <Segmented
          value={days}
          options={DAYS}
          onChange={(next) => {
            setDays(next)
            if (view.plan !== "free") store.act(setPlan(view.plan, Number(next)))
          }}
        />
      </Row>
      <div className="flex flex-wrap gap-2">
        <Act onClick={() => store.act(queuePlus())}>Queue Plus after Pro</Act>
      </div>
      <Row label="The next payment">
        <Segmented<PaymentOutcome>
          value={billing.outcome}
          options={[
            { value: "paid", label: "Lands" },
            { value: "pending", label: "Hangs" },
            { value: "failed", label: "Fails" }
          ]}
          onChange={(outcome) => store.act(setPaymentOutcome(outcome))}
        />
      </Row>
      {newest === undefined ? null : (
        <Row label={`The newest payment, ${newest.status}`}>
          <Segmented<PaymentOutcome>
            value={newest.status}
            options={[
              { value: "pending", label: "Pending" },
              { value: "paid", label: "Paid" },
              { value: "failed", label: "Failed" }
            ]}
            onChange={(status) => store.act(settleNewest(status))}
          />
        </Row>
      )}
    </Group>
  )
}
