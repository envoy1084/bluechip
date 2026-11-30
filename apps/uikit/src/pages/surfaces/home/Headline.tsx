// Home's top: the headline (`features/home/components/Headline.tsx`) and your money on the shared money card
// (`MoneyCard.tsx`), as the web app lays them out.
import { MoneyCard } from "@bluechip/ui/bluechip/portfolio-summary"
import { Sparkline, sparklineTone } from "@bluechip/ui/bluechip/sparkline"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { CASH, DAY_CHANGE, DAY_CHANGE_PERCENT, TOTAL } from "../money/examples.ts"
import { HEADLINE, WEEK } from "./examples.ts"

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

/** The last 7 days of your money, on the money card's right; hidden on a phone. */
function WeekSpark({ phone }: { readonly phone: boolean }) {
  if (phone) return null
  return (
    <div className="grid justify-items-end gap-1">
      <Sparkline
        values={WEEK}
        width={148}
        height={44}
        area
        label={`Your money over 7 days, ${TREND[sparklineTone(WEEK)]}`}
      />
      <span className="text-label-sm text-g-500">Last 7 days</span>
    </div>
  )
}

/**
 * Your money on home: its value with today's move and the week's shape, then your cash with Add cash. The web app's
 * mix strip and its legend sit between them; the mix bar is shown on its own page, so it's left out here.
 */
export function HomeMoneyCard({ phone = false }: { readonly phone?: boolean }) {
  return (
    <MoneyCard
      value={TOTAL}
      dayChange={DAY_CHANGE}
      dayChangePercent={DAY_CHANGE_PERCENT}
      aside={<WeekSpark phone={phone} />}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-g-100 pt-3 text-label text-g-500">
        <span>{formatMoney(CASH)} in cash to invest</span>
        <Button variant="secondary" size="sm">
          <Icon name="plus" size={14} />Add cash
        </Button>
      </div>
    </MoneyCard>
  )
}
