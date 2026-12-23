// Home's bottom pair: what's coming up this week (`features/home/components/ComingUpCard.tsx`) and the holdings that
// moved most today (`MoversCard.tsx`), on the shared stock row.
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { StockRow } from "@bluechip/ui/bluechip/stock-row"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { cn } from "@bluechip/ui/lib/cn"
import { formatMoney } from "@bluechip/ui/lib/format"
import { opens } from "../money/opens.ts"
import type { Mover, Upcoming } from "./examples.ts"

/** The coming week as a short timeline, then what live automations watch; nothing when nothing is coming. */
export function ComingUpCard({ upcoming, watching }: {
  readonly upcoming: ReadonlyArray<Upcoming>
  readonly watching: ReadonlyArray<{ readonly name: string; readonly watches: string }>
}) {
  if (upcoming.length === 0 && watching.length === 0) return null

  return (
    <PageSection title="Coming up">
      <div className="grid gap-3 rounded-lg bg-white px-4 py-3.5 shadow-e2">
        {upcoming.length === 0 ? null : (
          <ol className="grid">
            {upcoming.map((each) => (
              <li
                key={each.key}
                className="relative grid grid-cols-[12px_minmax(0,1fr)] gap-x-3 pb-3.5 last:pb-0 [&:last-child>i:last-of-type]:hidden"
              >
                <i
                  aria-hidden
                  className={cn(
                    "mt-[5px] size-2.5 rounded-full bg-white",
                    each.kind === "run" ?
                      "shadow-[inset_0_0_0_2px_var(--color-g-800)]" :
                      "shadow-[inset_0_0_0_2px_var(--color-warn)]"
                  )}
                />
                <i aria-hidden className="absolute top-[19px] bottom-0.5 left-[5px] w-px bg-g-200" />
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-label-sm text-g-500 tabular-nums">{each.when}</span>
                  <a href="#coming-up" className="text-body-sm font-semibold hover:underline focus-visible:underline">
                    {each.title}
                  </a>
                  {each.detail === "" ? null : <span className="text-label-sm text-g-600">{each.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {watching.length === 0 ?
          null :
          (
            <ul className={upcoming.length === 0 ? "grid gap-1.5" : "grid gap-1.5 border-t border-g-100 pt-3"}>
              {watching.map((line) => (
                <li key={line.name} className="flex items-center gap-2 text-label-sm text-g-600">
                  <Icon name="eye" size={14} className="shrink-0 text-g-400" />
                  <span className="min-w-0 truncate">
                    <b className="font-semibold text-g-800">{line.name}</b> watches {line.watches}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </div>
    </PageSection>
  )
}

/**
 * The holdings that moved most today, with what you hold and what today did to it (its own day, so the percent and the
 * dollars agree), each leading to the stock.
 */
export function MoversCard({ movers }: { readonly movers: ReadonlyArray<Mover> }) {
  if (movers.length === 0) return null

  return (
    <PageSection
      title="Moving today"
      actions={<Button variant="ghost" size="sm" onClick={opens("the portfolio")}>All holdings</Button>}
    >
      <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
        {movers.map((mover) => (
          <li key={mover.symbol} className="border-b border-g-100 last:border-b-0 [&>*]:border-b-0">
            <StockRow
              symbol={mover.symbol}
              name={mover.name}
              detail={`${formatMoney(mover.value)} held`}
              trailing={<PriceChange value={mover.percent} amount={mover.dollars} className="text-label-sm" />}
              href="#moving-today"
            />
          </li>
        ))}
      </ul>
    </PageSection>
  )
}
