// What an automation's runs came to (`features/automations/components/detail/ResultsSection.tsx`): how they ended,
// the money its trades moved, and what their sales locked in, or a block per card while the ledger is read.
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { RUN_RESULT, type RunResult } from "./examples.ts"
import { RESULT_MARK } from "./parts.tsx"

/** A results card: an illustration, a title and what it's about, then its body. */
function Panel({ illustration, title, sub, children }: {
  readonly illustration: IllustrationName
  readonly title: string
  readonly sub: string
  readonly children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-e2">
      <header className="flex items-center gap-3">
        <Illustration name={illustration} size={40} label="" aria-hidden className="shrink-0" />
        <div className="grid gap-0.5">
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</h3>
          <p className="text-label-sm text-g-500">{sub}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

const OUTCOMES: ReadonlyArray<readonly [RunResult, number]> = [["traded", 3], ["blocked", 1], ["failed", 1]]

const MOVED = [
  { label: "Bought", value: "$300.00", share: 1, tone: "bg-blue" },
  { label: "Sold", value: "$120.00", share: 0.4, tone: "bg-g-400" }
] as const

// Each card's height when stacked (realised money is the shortest), and side by side.
const PLACEHOLDERS = [
  { id: "outcomes", height: "h-[249px]" },
  { id: "moved", height: "h-[246px]" },
  { id: "realised", height: "h-[190px]" }
]

/** What its runs came to, from the ledger; `loading` holds each card's place. */
export function ResultsSection({ loading = false }: { readonly loading?: boolean }) {
  return (
    <section aria-labelledby="automation-results" aria-busy={loading || undefined} className="grid gap-3">
      <div className="grid gap-0.5 px-0.5">
        <h2 id="automation-results" className="text-[16px] font-semibold tracking-[-0.015em]">Results</h2>
        <p className="text-label-sm text-g-500">What its runs came to, from the ledger.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {loading ?
          PLACEHOLDERS.map(({ id, height }) => (
            <SkeletonBlock key={id} className={cn(height, "rounded-lg md:h-[263px]")} />
          )) :
          (
            <>
              <Panel illustration="bolt" title="How its runs ended" sub="5 runs in all">
                <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-g-100">
                  {OUTCOMES.map(([result, count]) => (
                    <div
                      key={result}
                      className={cn("h-full first:rounded-l-full last:rounded-r-full", RESULT_MARK[result])}
                      style={{ flexGrow: count }}
                    />
                  ))}
                </div>
                <ul className="grid gap-2">
                  {OUTCOMES.map(([result, count]) => (
                    <li key={result} className="flex items-center justify-between gap-3 text-[13.5px]">
                      <span className="flex items-center gap-2 text-g-700">
                        <i aria-hidden className={cn("size-2 rounded-full", RESULT_MARK[result])} />
                        {RUN_RESULT[result].label}
                      </span>
                      <b className="font-semibold tabular-nums">{count}</b>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
                  5 runs: 3 traded, 1 blocked, 1 failed.
                </p>
              </Panel>
              <Panel illustration="coins" title="Money moved" sub="4 trades filled">
                {MOVED.map((row) => (
                  <div key={row.label} className="grid gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex items-center gap-2 text-[13.5px] text-g-700">
                        <i aria-hidden className={cn("size-2 rounded-full", row.tone)} />
                        {row.label}
                      </span>
                      <b className="text-[13.5px] font-semibold tabular-nums">{row.value}</b>
                    </div>
                    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-g-100">
                      <div className={cn("h-full rounded-full", row.tone)} style={{ width: `${row.share * 100}%` }} />
                    </div>
                  </div>
                ))}
                <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
                  Costs: $1.26 in pool fees, $2.10 in bluechip fees and $0.84 of slippage, plus 0.0003 ETH of gas.
                </p>
              </Panel>
              <Panel illustration="chart" title="Realised" sub="From what its trades sold">
                <b className="text-[30px] leading-none font-semibold tracking-[-0.035em] text-gain tabular-nums">
                  +$14.20
                </b>
                <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">On $120.00 it sold.</p>
              </Panel>
            </>
          )}
      </div>
    </section>
  )
}
