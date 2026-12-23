// Home's top: the headline (`features/home/components/Headline.tsx`) and your money on the shared money card
// (`MoneyCard.tsx`): its value, the week's shape, what it's in as one strip (whole percents that add up), and your
// cash.
import { AllocationBar, allocationColor } from "@bluechip/ui/bluechip/allocation-bar"
import { MoneyCard } from "@bluechip/ui/bluechip/portfolio-summary"
import { Sparkline, sparklineTone } from "@bluechip/ui/bluechip/sparkline"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { formatMoney } from "@bluechip/ui/lib/format"
import { AddCashButton } from "../funding/AddCash.tsx"
import { CASH, DAY_CHANGE, TOTAL } from "../money/examples.ts"
import { HEADLINE, MIX, MIX_PERCENTS, WEEK } from "./examples.ts"

const TREND = { up: "up", down: "down", flat: "flat", brand: "flat" } as const

/** The day, a greeting by name, and where the US market stands; the line shimmers while the market loads. */
export function Headline({ marketLoading = false }: { readonly marketLoading?: boolean }) {
  return (
    <div className="grid gap-1">
      <span className="text-label-sm font-medium text-g-500">{HEADLINE.today}</span>
      <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.035em] text-balance">{HEADLINE.greeting}</h2>
      {marketLoading ?
        <SkeletonBlock className="h-[1lh] w-64 max-w-full text-body-sm" /> :
        <p className="text-body-sm text-pretty text-g-600">{HEADLINE.market}</p>}
    </div>
  )
}

/** Your money on home; `moved` shifts it by that many dollars, as a new price would. */
export function HomeMoneyCard({ moved = 0 }: { readonly moved?: number }) {
  const value = TOTAL + moved
  const dayChange = DAY_CHANGE + moved

  return (
    <MoneyCard
      value={value}
      dayChange={dayChange}
      dayChangePercent={(dayChange / (value - dayChange)) * 100}
      aside={
        <div className="grid justify-items-end gap-1 max-sm:hidden">
          <Sparkline
            values={[...WEEK.slice(0, -1), value]}
            width={148}
            height={44}
            area
            label={`Your money over 7 days, ${TREND[sparklineTone(WEEK)]}`}
          />
          <span className="text-label-sm text-g-500">Last 7 days</span>
        </div>
      }
    >
      <div className="grid gap-2">
        <AllocationBar parts={MIX} />
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-label-sm" aria-hidden>
          {MIX.map((part, index) => (
            <li key={part.id} className="flex items-center gap-1.5">
              <i className="size-2 rounded-full" style={{ background: allocationColor(part.id) }} />
              <span className="text-g-700">{part.label}</span>
              <span className="text-g-500 tabular-nums">{MIX_PERCENTS[index]}%</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-g-100 pt-3 text-label text-g-500">
        <span>{formatMoney(CASH)} in cash to invest</span>
        <AddCashButton />
      </div>
    </MoneyCard>
  )
}
