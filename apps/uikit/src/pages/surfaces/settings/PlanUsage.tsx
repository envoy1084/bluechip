// The plan page (`features/settings/screens/PlanScreen.tsx`): the plan in force and what comes next, what a larger
// plan would have saved, changing plan (`ChangePlanDialog.tsx`) and paying with Face ID, your payments
// (`PaymentHistory.tsx`), usage, and gas (`GasSection.tsx`). Every plan, date and amount is an example.
import { GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { type UsageItem, UsageList } from "@bluechip/ui/bluechip/usage-list"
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
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { SignedChangeDialog } from "./SignedChange.tsx"

export type PlanState = "free" | "plus" | "raised" | "loading" | "error" | "billingFailed"

const FREE_INCLUDES = [
  "A 0.30% bluechip fee on each trade",
  "2 agents",
  "5 active automations",
  "Automations as often as every hour",
  "Sponsored gas, or gas from your cash",
  "100 memories",
  "Telegram",
  "Chats kept for 90 days",
  "The assistant's quick model"
]

const PLUS_INCLUDES = [
  "A 0.15% bluechip fee on each trade",
  "5 agents",
  "25 active automations",
  "Automations as often as every 5 minutes",
  "Sponsored gas, or gas from your cash",
  "1,000 memories",
  "Telegram",
  "Chats kept for a year",
  "The assistant's standard model, or its quick one"
]

const money = (value: number) => `$${value.toFixed(2)}`

const USAGE: ReadonlyArray<UsageItem> = [
  { id: "gas", label: "Sponsored gas", used: 0.42, limit: 1, period: "month", resetsAt: "1 Jan", format: money },
  {
    id: "usdc",
    label: "Gas paid from your cash",
    used: 0.18,
    limit: null,
    period: "month",
    resetsAt: "1 Jan",
    format: money
  },
  { id: "runs", label: "Automation runs", used: 9, limit: 24, period: "day", resetsAt: "05:30 your time" },
  { id: "locks", label: "Agent locks and renewals", used: 3, limit: 20, period: "month", resetsAt: "1 Jan" },
  {
    id: "assistant",
    label: "Assistant spending",
    used: 0.02,
    limit: 0.05,
    period: "day",
    resetsAt: "05:30 your time",
    format: money
  },
  { id: "exports", label: "Exports", used: 1, limit: 2, period: "month", resetsAt: "1 Jan" }
]

/** Your plan card, the saving a larger plan would have made, your payments and what you've used, in a state. */
export function PlanAndUsage({ state }: { readonly state: PlanState }) {
  const [retried, setRetried] = useState(false)
  const [changing, setChanging] = useState(false)
  const shown = state === "error" && retried ? "free" : state

  if (shown === "loading" || shown === "error") {
    return (
      <div className="grid gap-[18px]">
        <PlanCard state={shown} name="" includes={[]} onRetry={() => setRetried(true)} />
        <UsageList state={shown} items={[]} onRetry={() => setRetried(true)} />
      </div>
    )
  }

  const plus = shown === "plus"
  return (
    <div className="grid gap-[18px]">
      <PlanCard
        name={plus ? "Plus" : "Free"}
        {...(shown === "billingFailed" ?
          {} :
          { summary: plus ? "Plus runs until Fri 3 Jan, then Free unless you pay again." : "You're on Free." })}
        includes={plus ? PLUS_INCLUDES : FREE_INCLUDES}
        {...(shown === "raised" ? { note: "bluechip set your automation runs to 200 a day until Thu 31 Dec." } : {})}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm">View all plans</Button>
            <Button
              size="sm"
              variant={plus ? "secondary" : "primary"}
              disabled={shown === "billingFailed"}
              onClick={() => setChanging(true)}
            >
              {plus ? "Change plan" : "Upgrade"}
            </Button>
          </div>
        }
      />
      {plus || shown === "billingFailed" ? null : (
        <p className="rounded-lg bg-blue-50 px-4 py-3 text-label text-g-700">
          At what you traded in the last 30 days, Plus would have saved you $6.00 a month.
        </p>
      )}
      {shown === "billingFailed" ?
        <LoadProblem what="your plans and payments" onRetry={() => undefined} /> :
        (
          <>
            <ChangePlanDialog yours={plus ? "Plus" : "Free"} open={changing} onOpenChange={setChanging} />
            <Payments paid={plus} />
          </>
        )}
      <UsageList
        items={shown === "raised" ? USAGE.map((item) => item.id === "runs" ? { ...item, limit: 200 } : item) : USAGE}
      />
    </div>
  )
}

type Period = "month" | "year"

const PRICES = { Free: null, Plus: { month: 9, year: 90 }, Pro: { month: 29, year: 290 } } as const

const PITCHES = {
  Free: "Try agents and automations with real money, at bluechip's standard fee.",
  Plus: "For a few agents trading every week, at half the fee.",
  Pro: "For running many agents and automations, at the lowest fee."
} as const

const FEES = { Free: "0.30%", Plus: "0.15%", Pro: "0.05%" } as const

type PlanName = keyof typeof PRICES

/** What choosing a plan does for you, from the one you're on: a button, a note, or nothing. */
const choiceOf = (plan: PlanName, yours: "Free" | "Plus", period: Period) => {
  if (plan === "Free") {
    return yours === "Free" ? null : { note: "You go back to Free when Plus ends, unless you pay again." }
  }
  if (plan === yours) return { label: `Add a ${period} of ${plan}` }
  return { label: yours === "Free" ? `Get ${plan}` : `Upgrade to ${plan}` }
}

/** Changing plan: the period, the three plans with what choosing each does, then the payment, signed with Face ID. */
function ChangePlanDialog(
  { yours, open, onOpenChange }: {
    readonly yours: "Free" | "Plus"
    readonly open: boolean
    readonly onOpenChange: (open: boolean) => void
  }
) {
  const [period, setPeriod] = useState<Period>("month")
  const [paying, setPaying] = useState<PlanName | null>(null)
  const [short, setShort] = useState(false)

  const choose = (plan: PlanName) => {
    // The kit's Pro costs more than the example's cash, to show the problem.
    if (plan === "Pro") return setShort(true)
    setShort(false)
    onOpenChange(false)
    setPaying(plan)
  }

  const price = paying === null ? null : PRICES[paying]
  const credit = yours === "Plus" && paying !== "Plus"
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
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
              onValueChange={(value) => setPeriod(value as Period)}
              className="w-auto justify-self-start"
            >
              <TabsList aria-label="Pay by">
                <TabsTab value="month">Monthly</TabsTab>
                <TabsTab value="year">Yearly, two months free</TabsTab>
              </TabsList>
            </Tabs>

            {short ?
              (
                <Alert variant="warning">
                  <AlertDescription>
                    You have $12.40 in cash, less than this costs. Add cash, then try again.
                  </AlertDescription>
                  <AlertAction>
                    <Button size="sm" variant="secondary">Add cash</Button>
                  </AlertAction>
                </Alert>
              ) :
              null}

            <ul aria-label="Plans" className="grid gap-2.5">
              {(Object.keys(PRICES) as ReadonlyArray<PlanName>).map((plan) => {
                const cost = PRICES[plan]
                const choice = choiceOf(plan, yours, period)
                const current = plan === yours
                return (
                  <li
                    key={plan}
                    aria-label={plan}
                    className={cn(
                      "grid gap-3 rounded-lg bg-white p-4 shadow-e1",
                      current && "shadow-[inset_0_0_0_1.5px_var(--color-blue)]"
                    )}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="flex items-center gap-2">
                        <b className="text-body font-semibold">{plan}</b>
                        {current ? <StatusPill tone="pending">Your plan</StatusPill> : null}
                      </span>
                      <span className="text-label text-g-600 tabular-nums">
                        <b className="text-body font-semibold text-ink">
                          {cost === null ? "Free" : money(cost[period])}
                        </b>
                        {cost === null ? null : ` a ${period}`}, {FEES[plan]} a trade
                      </span>
                    </div>
                    <p className="text-label-sm text-pretty text-g-500">
                      {PITCHES[plan]}
                      {cost !== null && period === "year"
                        ? ` ${money(cost.year / 12)} a month, paid for the year.`
                        : ""}
                    </p>
                    {choice === null ?
                      null :
                      "note" in choice ?
                      <p className="text-label-sm text-g-600">{choice.note}</p> :
                      (
                        <Button
                          className="h-auto min-h-[38px] w-full py-2 text-balance whitespace-normal sm:w-auto sm:justify-self-end"
                          size="sm"
                          variant={current ? "secondary" : "primary"}
                          onClick={() => choose(plan)}
                        >
                          {choice.label}
                        </Button>
                      )}
                  </li>
                )
              })}
            </ul>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <SignedChangeDialog
        open={paying !== null}
        onClose={() => setPaying(null)}
        words={{
          title: `Pay for ${paying ?? ""}`,
          description: price === null ? null : (
            <span className="mt-1 grid gap-2">
              <span className="grid divide-y divide-ink/6 rounded-[12px] px-3 surface-well">
                {[
                  [`${paying} for a ${period}`, money(price[period])],
                  ...(credit ? [["Your current plan's unused part", "−$4.50"]] : []),
                  ["You pay now, in USDC", money(price[period] - (credit ? 4.5 : 0))],
                  ["Starts", paying === yours ? "Fri 3 Jan" : "Now"],
                  ["Runs until", period === "month" ? "Mon 3 Feb" : "Sat 3 Jan 2028"]
                ].map(([label, value]) => (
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
          done: `${paying ?? ""} is paid for`,
          doneDescription: paying === yours ?
            "It starts when your current plan ends." :
            `Your plan is ${paying ?? ""} now, with its fee and limits.`,
          failed: "The payment didn't go through"
        }}
      />
    </>
  )
}

const TONES = { pending: "pending", paid: "positive", failed: "negative" } as const

const PAYMENTS = [
  {
    id: "p2",
    title: "Plus for a month",
    detail: "Thu 3 Dec to Sun 3 Jan, $4.50 credited",
    amount: "$4.50",
    status: "pending",
    statusText: "On its way"
  },
  {
    id: "p1",
    title: "Plus for a month",
    detail: "Tue 3 Nov to Thu 3 Dec",
    amount: "$9.00",
    status: "paid",
    statusText: "Paid"
  },
  {
    id: "p0",
    title: "Pro for a month",
    detail: "Tue 3 Nov to Thu 3 Dec",
    amount: "$29.00",
    status: "failed",
    statusText: "Didn't go through"
  }
] as const

/** Every payment for a plan, newest first: what it bought, for when, what it cost and where it stands. */
function Payments({ paid }: { readonly paid: boolean }) {
  return (
    <section aria-labelledby="payments" className="grid gap-3">
      <h2 id="payments" className="text-title-3 font-semibold">Payments</h2>
      {!paid ?
        (
          <p className="text-label text-g-600">
            No payments yet. Free costs nothing; a paid plan's payments show here.
          </p>
        ) :
        (
          <ul className="grid divide-y divide-g-100 rounded-lg bg-white px-4 shadow-e1">
            {PAYMENTS.map((line) => (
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

export type GasState = "ready" | "limited" | "refused" | "failed" | "loading" | "error"

const GAS_PROBLEMS: Partial<Record<GasState, string>> = {
  refused: "Your plan doesn't include that gas setting. Nothing changed.",
  failed: "We couldn't change your gas setting. Nothing changed, so try again."
}

/** Who pays your trades' gas, in its card on the plan page; saved as soon as it's chosen. */
export function GasSection({ state }: { readonly state: GasState }) {
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | undefined>(undefined)

  return (
    <SettingsSection
      title="Gas"
      description="Who pays for your trades' gas. Safety actions, like pausing an agent, are always sponsored."
      illustration="bolt"
    >
      <div className="grid gap-3 py-5">
        {state === "loading" || state === "error" ?
          <GasModePicker heading={false} state={state} onRetry={() => undefined} /> :
          (
            <GasModePicker
              heading={false}
              defaultValue="sponsoredFirst"
              {...(state === "limited" ? { allowed: ["sponsoredOnly"] } : {})}
              disabled={saving}
              onValueChange={() => {
                setSaving(true)
                setProblem(undefined)
                setTimeout(() => {
                  setSaving(false)
                  setProblem(GAS_PROBLEMS[state])
                }, 600)
              }}
            />
          )}
        {problem === undefined ? null : (
          <p role="alert" className="flex items-center gap-1.5 text-label text-g-700">
            <Icon name="error" size={14} className="text-loss" />
            {problem}
          </p>
        )}
      </div>
    </SettingsSection>
  )
}
