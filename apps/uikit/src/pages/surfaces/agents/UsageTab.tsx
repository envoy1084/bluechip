// An agent's Usage tab (`features/agents/components/detail/UsageCard.tsx`, `usage/UsageHero.tsx`, `usage/LimitCard.tsx`):
// how much room it has left today, the time until its counts reset, then each limit as a card. The app's dial against
// the day (`usage-dial`) and each card's bar (`usage-meter`) are left out of the kit.
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { type ExampleAgent, type ExampleLimit, LIMITS } from "./examples.ts"
import { IllustratedEmpty, PageSection } from "./frame.tsx"

/** One limit as a card: what it counts, how much is used, and what's left, pinned to the bottom. */
export function LimitCard({ limit }: { readonly limit: ExampleLimit }) {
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
          value={limit.used}
          {...(limit.format === undefined ? {} : { format: limit.format })}
          className="text-[28px] leading-none font-semibold tracking-[-0.03em]"
        />
        <span className="text-label text-g-500 tabular-nums">{limit.of}</span>
      </div>
      <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">{limit.footer}</p>
    </section>
  )
}

/** Today at a glance: room left in a headline and a sentence, and the time until its counts start again. */
export function UsageHero({ agent, used = false }: { readonly agent: ExampleAgent; readonly used?: boolean }) {
  return (
    <section
      aria-label="Room left today"
      className="grid items-center gap-6 rounded-lg bg-white p-5 shadow-e2 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6"
    >
      <Illustration
        name={used ? "moon" : "hourglass"}
        variant="halftone"
        size={148}
        animate
        className="justify-self-center max-sm:hidden"
      />
      <div className="grid content-center gap-4">
        <div className="grid gap-2">
          {used ?
            <StatusPill tone="negative">Used up</StatusPill> :
            <StatusPill tone="positive">Plenty left</StatusPill>}
          <h4 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance">
            {used ? "Done for today" : "$110 left to spend today"}
          </h4>
          <p className="max-w-[56ch] text-body-sm text-pretty text-g-600">
            {used ?
              `${agent.name} used all of today's $50 budget, so it waits until 01:00.` :
              `${agent.name} has spent $140 of its $250 budget and made 4 of its 12 trades, with 58% of the day gone.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3.5 py-2.5 surface-well">
          <Icon name="clock" size={16} className="text-blue" />
          <span className="text-label-sm text-g-600">{used ? "Starts again in" : "Its limits reset in"}</span>
          <span role="timer" className="text-[17px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
            10:04:31
          </span>
          <span className="text-label-sm text-g-500">at 01:00, midnight UTC</span>
        </div>
      </div>
    </section>
  )
}

/** The tab in one of its states. */
export function UsageTab({ agent, state }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "used" | "loading" | "error" | "ended"
}) {
  if (state === "ended") {
    return (
      <IllustratedEmpty illustration="hourglass" title="Nothing to count">
        {agent.name}'s session has ended, so nothing counts against its limits now.
      </IllustratedEmpty>
    )
  }

  return (
    <PageSection
      title="Today's usage"
      description="Read from Base: the counts its policies check before every trade. The tick on a bar is how much of the day has gone."
    >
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
          <div className="grid gap-4">
            <UsageHero agent={agent} used={state === "used"} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LIMITS.map((limit) => <LimitCard key={limit.title} limit={limit} />)}
            </div>
          </div>
        )}
    </PageSection>
  )
}
