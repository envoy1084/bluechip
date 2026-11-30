// An agent's Usage tab (`features/agents/components/detail/usage/UsageHero.tsx`, `LimitCard.tsx`): room left today
// with its budget on a dial against the day, the time until its counts reset, then each limit as a card.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { formatDollars } from "@bluechip/ui/lib/agent-limits"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { useEffect, useState } from "react"
import { type ExampleAgent, type ExampleLimit, LIMITS } from "./examples.ts"
import { useRetry } from "./useRetry.ts"

const BUDGET = 250
const DAY_GONE = 0.58

/** One limit as a card: what it counts, how much is used on a bar against the day, and what's left. */
function LimitCard({ limit, used = limit.used }: { readonly limit: ExampleLimit; readonly used?: number }) {
  return (
    <section aria-label={limit.title} className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-e2">
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <Illustration name={limit.illustration} size={40} label="" aria-hidden />
          <h4 className="text-[14px] font-semibold tracking-[-0.01em]">{limit.title}</h4>
        </span>
        {limit.pill === null ? null : <StatusPill tone={limit.pill.tone}>{limit.pill.label}</StatusPill>}
      </header>
      <div className="flex items-baseline gap-1.5">
        <NumberRoll
          value={used}
          {...(limit.format === undefined ? {} : { format: limit.format })}
          className="text-[28px] leading-none font-semibold tracking-[-0.03em]"
        />
        <span className="text-label text-g-500 tabular-nums">{limit.of}</span>
      </div>
      {limit.limit === null ? null : <UsageMeter compact used={used} limit={limit.limit} dayGone={DAY_GONE} />}
      <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
        {typeof limit.footer === "string" ? limit.footer : limit.footer(used)}
      </p>
    </section>
  )
}

/** The time left until midnight UTC, ticking each second. */
function Countdown({ stopped }: { readonly stopped: boolean }) {
  const [left, setLeft] = useState(10 * 3600 + 4 * 60 + 31)

  useEffect(() => {
    const timer = setInterval(() => setLeft((now) => Math.max(0, now - 1)), 1000)
    return () => clearInterval(timer)
  }, [])

  const clock = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
    .map((part) => String(part).padStart(2, "0")).join(":")

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3.5 py-2.5 surface-well">
      <Icon name="clock" size={16} className="text-blue" />
      <span className="text-label-sm text-g-600">{stopped ? "Starts again in" : "Its limits reset in"}</span>
      <span role="timer" className="text-[17px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
        {clock}
      </span>
      <span className="text-label-sm text-g-500">at 01:00</span>
    </div>
  )
}

/** Today at a glance: room left in a headline, the countdown, and the budget on a dial against the day. */
function UsageHero({ agent, spent, trades }: {
  readonly agent: ExampleAgent
  readonly spent: number
  readonly trades: number
}) {
  const used = spent >= BUDGET

  return (
    <section
      aria-label="Room left today"
      className="grid items-center gap-6 rounded-lg bg-white p-5 shadow-e2 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:p-6"
    >
      <div className="grid content-center gap-4">
        <div className="grid gap-2">
          {used ?
            <StatusPill tone="negative">Used up</StatusPill> :
            <StatusPill tone="positive">Plenty left</StatusPill>}
          <h4 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance">
            {used ? "Done for today" : `${formatDollars(BUDGET - spent)} left to spend today`}
          </h4>
          <p className="max-w-[56ch] text-body-sm text-pretty text-g-600">
            {used ?
              `${agent.name} used all of today's budget.` :
              `${agent.name} has spent ${formatDollars(spent)} of ${
                formatDollars(BUDGET)
              } and made ${trades} of 12 trades.`}
          </p>
        </div>
        <Countdown stopped={used} />
      </div>
      <UsageMeter
        variant="dial"
        label="Daily budget"
        used={Math.min(spent, BUDGET)}
        limit={BUDGET}
        dayGone={DAY_GONE}
        format={(value) => formatDollars(value)}
        className="justify-self-center"
      />
    </section>
  )
}

/** The tab in one of its states; `spent` and `trades` are today's, which the kit's controls change. */
export function UsageTab({ agent, state: initial, spent = 140, trades = 4 }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "used" | "loading" | "error" | "ended"
  readonly spent?: number
  readonly trades?: number
}) {
  const [state, retry] = useRetry(initial, "loading", "loaded")

  if (state === "ended") {
    return (
      <IllustratedEmpty illustration="hourglass" title="Nothing to count">
        {agent.name}'s session has ended.
      </IllustratedEmpty>
    )
  }

  return (
    <PageSection title="Today's usage" description="Read from Base before every trade." level="h3">
      {state === "loading" ?
        (
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-[244px] w-full rounded-lg" />
            <SkeletonBlock className="h-[186px] w-full rounded-lg" />
          </div>
        ) :
        state === "error" ?
        <LoadProblem what="its usage" variant="card" onRetry={retry} /> :
        (
          <div className="grid gap-4 @container">
            <UsageHero agent={agent} spent={state === "used" ? BUDGET : spent} trades={trades} />
            <div className="grid gap-4 @xl:grid-cols-2 @[640px]:grid-cols-3">
              {LIMITS.map((limit, index) => (
                <LimitCard key={limit.title} limit={limit} {...(index === 0 ? { used: trades } : {})} />
              ))}
            </div>
          </div>
        )}
    </PageSection>
  )
}
