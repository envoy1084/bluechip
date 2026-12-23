// An agent's Results tab (`features/agents/components/detail/results/`): its profit, what it moved and what that cost,
// how its rules decided, and a rebalancer's drift from its target mix (`AgentResults.tsx`, `ResultsPanels.tsx`).
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { LineChart } from "@bluechip/ui/components/chart"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import type { ExampleAgent } from "./examples.ts"
import { useRetry } from "./useRetry.ts"

const PROFIT = [0, 4.2, 2.8, 9.6, 14.1, 11.3, 18.9, 24.6, 21.2, 29.8, 33.4, 38.07]
const DAYS = [
  "3 Nov",
  "6 Nov",
  "9 Nov",
  "12 Nov",
  "15 Nov",
  "18 Nov",
  "21 Nov",
  "24 Nov",
  "26 Nov",
  "27 Nov",
  "28 Nov",
  "29 Nov"
]
const DRIFT = [1.2, 2.1, 3.4, 4.8, 5.3, 1.1, 1.9, 2.6, 3.1, 3.8, 4.2, 2.4]

/** A results card: an illustration, a title and what it's about, then its body. */
function Panel({ illustration, title, sub, className, children }: {
  readonly illustration: IllustrationName
  readonly title: string
  readonly sub: string
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <section aria-label={title} className={cn("flex flex-col gap-4 rounded-lg bg-white p-5 shadow-e2", className)}>
      <header className="flex items-center gap-3">
        <Illustration name={illustration} size={40} label="" aria-hidden className="shrink-0" />
        <div className="grid gap-0.5">
          <h4 className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</h4>
          <p className="text-label-sm text-g-500">{sub}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

function ShareRow({ label, value, share, tone }: {
  readonly label: string
  readonly value: string
  readonly share: number
  readonly tone: string
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-[13.5px] text-g-700">
          <i aria-hidden className={cn("size-2 rounded-full", tone)} />
          {label}
        </span>
        <b className="text-[13.5px] font-semibold tabular-nums">{value}</b>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-g-100">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
    </div>
  )
}

const FOOT = "mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600"

/** The tab in one of its states. */
export function ResultsTab({ agent, state: initial }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "loading" | "empty" | "error"
}) {
  const [state, retry] = useRetry(initial, "loading", "loaded")

  return (
    <section aria-labelledby={`results-${agent.id}`} className="grid content-start gap-3">
      <SectionHeader
        id={`results-${agent.id}`}
        level="h3"
        title="Results"
        description="What it made or lost since it started, what it moved and what that cost, from the ledger."
      />
      {state === "loading" ?
        (
          <div aria-busy className="grid gap-4">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <SkeletonBlock className="h-[320px] w-full rounded-lg" />
              <SkeletonBlock className="h-[320px] w-full rounded-lg" />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {["a", "b", "c"].map((key) => <SkeletonBlock key={key} className="h-[200px] w-full rounded-lg" />)}
            </div>
          </div>
        ) :
        state === "error" ?
        <LoadProblem what="its results" onRetry={retry} /> :
        state === "empty" ?
        (
          <IllustratedEmpty illustration="chart" title="No results yet">
            Once {agent.name} trades, its profit, what it bought and sold, and its costs show up here.
          </IllustratedEmpty>
        ) :
        <Loaded agent={agent} />}
    </section>
  )
}

function Loaded({ agent }: { readonly agent: ExampleAgent }) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <PortfolioChart
          title="Profit and loss"
          measure="profit"
          ranges={[{
            id: "All",
            description: "Since it started",
            points: PROFIT.map((value, index) => ({ value, label: DAYS[index]! }))
          }]}
        />
        <section
          aria-label="Its contribution"
          className="flex flex-col justify-between gap-5 rounded-lg bg-white p-5 shadow-e2"
        >
          <div className="grid gap-1">
            <span className="text-label text-g-600">Its contribution</span>
            <b className="text-[34px] leading-[1.1] font-semibold tracking-[-0.035em] text-gain tabular-nums">
              +$38.07
            </b>
            <span className="flex flex-wrap items-center gap-1.5 text-label-sm text-g-500">
              <PriceChange value={2.9} size="sm" />
              on what it bought
            </span>
          </div>
          <dl className="grid gap-3 border-t border-g-100 pt-4">
            {[["Realised", "Locked in by its sales", "+$12.40"], [
              "Unrealised",
              "On what it bought and you still hold",
              "+$25.67"
            ]].map(([label, hint, amount]) => (
              <div key={label} className="flex items-start justify-between gap-3">
                <div className="grid gap-0.5">
                  <dt className="text-[13.5px] font-medium">{label}</dt>
                  <dd className="text-caption text-g-500">{hint}</dd>
                </div>
                <dd className="text-[15px] font-semibold text-gain tabular-nums">{amount}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Panel illustration="coins" title="Money moved" sub="14 trades filled">
          <div className="grid gap-3">
            <ShareRow label="Bought" value="$1,312.50" share={1} tone="bg-blue" />
            <ShareRow label="Sold" value="$486.20" share={0.37} tone="bg-g-400" />
          </div>
          <p className={FOOT}>$826.30 more put into stocks than taken out.</p>
        </Panel>
        <Panel illustration="receipt" title="What it cost" sub="Pool fees, bluechip's fees and slippage">
          <b className="text-[26px] leading-none font-semibold tracking-[-0.03em] tabular-nums">$9.46</b>
          <div className="grid gap-3">
            <ShareRow label="Pool fees" value="$3.60" share={0.8} tone="bg-[#f5b400]" />
            <ShareRow label="bluechip fees" value="$4.50" share={1} tone="bg-blue" />
            <ShareRow label="Slippage" value="$1.36" share={0.3} tone="bg-loss" />
          </div>
          <p className={FOOT}>0.53% of the $1,798.70 it traded.</p>
        </Panel>
        <Panel illustration="shield" title="Its rules" sub="17 trades checked onchain">
          <div className="flex items-baseline gap-2">
            <b className="text-[26px] leading-none font-semibold tracking-[-0.03em] tabular-nums">14</b>
            <span className="text-label-sm text-g-500">passed, 3 blocked</span>
          </div>
          <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-g-100">
            <div className="h-full bg-gain" style={{ width: "82%" }} />
            <div className="h-full bg-loss" style={{ width: "18%" }} />
          </div>
          <ul className="mt-auto grid gap-2 border-t border-g-100 pt-3">
            {[["Fair price", "2 times"], ["Trade size", "once"]].map(([policy, count]) => (
              <li key={policy} className="flex items-center justify-between gap-3 text-[13.5px]">
                <span className="flex items-center gap-2 text-g-700">
                  <Icon name="stop-sign" size={13} className="text-loss" />
                  {policy}
                </span>
                <b className="font-semibold tabular-nums">{count}</b>
              </li>
            ))}
          </ul>
        </Panel>
        {agent.rebalances === true ?
          (
            <Panel
              illustration="target"
              title="Drift from its target mix"
              sub="It rebalances once the mix is 5% off"
              className="md:col-span-3"
            >
              <div className="flex items-baseline gap-2">
                <b className="text-[26px] leading-none font-semibold tracking-[-0.03em] tabular-nums">2.4%</b>
                <span className="text-label-sm font-medium text-gain">within its band</span>
              </div>
              <LineChart
                title="Drift from its target mix, last 30 days"
                labels={DAYS}
                series={[
                  { key: "drift", label: "Drift", values: DRIFT },
                  { key: "trigger", label: "Rebalances at", values: DRIFT.map(() => 5), color: "var(--color-g-300)" }
                ]}
                height={180}
                formatValue={(value) => `${value.toFixed(1)}%`}
                formatTick={(value) => `${value}%`}
              />
            </Panel>
          ) :
          null}
      </div>
    </div>
  )
}
