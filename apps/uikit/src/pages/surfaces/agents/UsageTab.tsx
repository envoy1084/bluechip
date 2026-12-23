// An agent's Usage tab (`features/agents/components/detail/UsageCard.tsx`, `usage/UsageHero.tsx`, `LimitCard.tsx`,
// `StandingPill.tsx`): room left today with its budget on a dial against the day, the time until its counts reset,
// then each limit as a card.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { formatDollars } from "@bluechip/ui/lib/agent-limits"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { useEffect, useState } from "react"
import { type ExampleAgent, type ExampleLimit, LIMITS } from "./examples.ts"

const BUDGET = 250
const TRADES = 12
const DAY_GONE = 0.58

type Standing = "room" | "nearly" | "used"

const PILL: Readonly<Record<Standing, { readonly label: string; readonly tone: StatusTone }>> = {
  room: { label: "Plenty left", tone: "positive" },
  nearly: { label: "Nearly used", tone: "attention" },
  used: { label: "Used up", tone: "negative" }
}

// Nearly used from 80% of its cap.
const standingOf = (used: number, limit: number): Standing =>
  used >= limit ? "used" : used * 5 >= limit * 4 ? "nearly" : "room"

/** One limit as a card: what it counts, how much is used on a bar against the day, and what's left. */
function LimitCard({ limit, used = limit.used }: { readonly limit: ExampleLimit; readonly used?: number }) {
  const pill = limit.limit === null ? limit.pill : PILL[standingOf(used, limit.limit)]
  return (
    <section aria-label={limit.title} className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-e2">
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <Illustration name={limit.illustration} size={40} label="" aria-hidden />
          <h4 className="text-[14px] font-semibold tracking-[-0.01em]">{limit.title}</h4>
        </span>
        {pill === null ? null : <StatusPill tone={pill.tone}>{pill.label}</StatusPill>}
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
      {/* Two lines kept for every footer, so the dividers of a row of cards line up. */}
      <p className="mt-auto min-h-[calc(2lh+0.75rem)] border-t border-g-100 pt-3 text-label-sm text-g-600">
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

  const clock = `${Math.floor(left / 3600)}:${
    [Math.floor(left / 60) % 60, left % 60].map((part) => String(part).padStart(2, "0")).join(":")
  }`

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3.5 py-2.5 surface-well">
      <Icon name="clock" size={16} className="text-blue" />
      <span className="text-label-sm text-g-600">{stopped ? "Starts again in" : "Its limits reset in"}</span>
      <span role="timer" className="text-[17px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
        {clock}
      </span>
      <span className="text-label-sm text-g-500">at 01:00, midnight UTC</span>
    </div>
  )
}

/** Today at a glance: room left in a headline, the countdown, and the budget on a dial against the day. */
function UsageHero({ agent, spent, trades }: {
  readonly agent: ExampleAgent
  readonly spent: number
  readonly trades: number
}) {
  const standing = [standingOf(spent, BUDGET), standingOf(trades, TRADES)].reduce((worst, next) =>
    (["room", "nearly", "used"] as const).indexOf(next) > (["room", "nearly", "used"] as const).indexOf(worst) ?
      next :
      worst
  )
  const used = standing === "used"

  return (
    <section
      aria-label="Room left today"
      className="grid items-center gap-6 rounded-lg bg-white p-5 shadow-e2 sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[auto_minmax(0,1fr)_auto]"
    >
      <Illustration
        name={used ? "moon" : "hourglass"}
        variant="halftone"
        size={148}
        animate
        className="hidden justify-self-center lg:block"
      />
      <div className="grid content-center gap-4">
        <div className="grid gap-2">
          <StatusPill tone={PILL[standing].tone}>{PILL[standing].label}</StatusPill>
          <h4 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance">
            {used ? "Done for today" : `${formatDollars(BUDGET - spent)} left to spend today`}
          </h4>
          <p className="max-w-[56ch] text-body-sm text-pretty text-g-600">
            {used ?
              `${agent.name} used all of today's ${
                formatDollars(BUDGET)
              } budget, so it waits until 01:00, midnight UTC.` :
              `${agent.name} has spent ${formatDollars(spent)} of its ${
                formatDollars(BUDGET)
              } budget and made ${trades} of its ${TRADES} trades, with ${
                Math.round(DAY_GONE * 100)
              }% of the day gone.`}
          </p>
        </div>
        <Countdown stopped={used} />
      </div>
      <UsageMeter
        variant="dial"
        label="Spent today"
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
export function UsageTab({ agent, state, spent = 140, trades = 4 }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "used" | "loading" | "error" | "ended" | "unlocked"
  readonly spent?: number
  readonly trades?: number
}) {
  if (state === "ended" || state === "unlocked") {
    return (
      <IllustratedEmpty illustration="hourglass" title={state === "ended" ? "Nothing to count" : "Nothing counted yet"}>
        {state === "ended" ?
          `${agent.name}'s session has ended, so nothing counts against its limits now.` :
          `Once its limits are locked on Base, what ${agent.name} spends and trades each day shows up here.`}
      </IllustratedEmpty>
    )
  }

  return (
    <section aria-labelledby={`usage-${agent.id}`} className="grid content-start gap-4">
      <SectionHeader
        id={`usage-${agent.id}`}
        level="h3"
        title="Today's usage"
        description="Read from Base: the counts its rules check before every trade. The tick on a bar is how much of the day has gone."
      />
      {state === "loading" ?
        (
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-[244px] w-full rounded-lg" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {["a", "b", "c"].map((key) => <SkeletonBlock key={key} className="h-[186px] w-full rounded-lg" />)}
            </div>
          </div>
        ) :
        state === "error" ?
        (
          <p className="rounded-lg bg-white p-5 text-body-sm text-g-600 shadow-e2">
            We couldn't read its usage from Base just now. Try again in a moment.
          </p>
        ) :
        (
          <>
            <UsageHero agent={agent} spent={state === "used" ? BUDGET : spent} trades={trades} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LIMITS.map((limit, index) => (
                <LimitCard key={limit.title} limit={limit} {...(index === 0 ? { used: trades } : {})} />
              ))}
            </div>
          </>
        )}
    </section>
  )
}
