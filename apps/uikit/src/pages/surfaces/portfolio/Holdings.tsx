// What you own (`HoldingsCard.tsx`), what each stock and agent added (`ContributionsCard.tsx`) and your mix
// (`MixCard.tsx`), as `features/portfolio/` lays them out.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AllocationDonut } from "@bluechip/ui/bluechip/allocation-donut"
import { CashHoldingRow, HoldingRow } from "@bluechip/ui/bluechip/holding-row"
import { StockRow } from "@bluechip/ui/bluechip/stock-row"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { ListCardHeader } from "@bluechip/ui/layout/list-card-header"
import { formatChange } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { CASH, HOLDINGS, TOTAL } from "../money/examples.ts"
import { opens } from "../money/opens.ts"
import { AGENT_LINES, STOCK_LINES } from "./examples.ts"

type Sort = "value" | "today" | "name"

const SORTS: ReadonlyArray<Sort> = ["value", "today", "name"]

/** What you own, biggest first (or by today's move, or by name), with cash always last. */
export function HoldingsCard() {
  const [sort, setSort] = useState<Sort>("value")
  const holdings = HOLDINGS.toSorted((a, b) =>
    sort === "name" ?
      a.stock.name.localeCompare(b.stock.name) :
      sort === "today" ?
      b.stock.change - a.stock.change :
      b.value - a.value
  )

  return (
    <section aria-labelledby="kit-holdings-title" className="overflow-hidden rounded-lg bg-white shadow-e2">
      <ListCardHeader
        id="kit-holdings-title"
        title="Holdings"
        actions={
          <Tabs
            variant="segmented"
            value={sort}
            onValueChange={(value) => setSort(SORTS.find((each) => each === value) ?? "value")}
          >
            <TabsList
              aria-label="Sort holdings"
              className="[&_[role=tab]]:h-[26px] [&_[role=tab]]:px-2.5 [&_[role=tab]]:text-label-sm"
            >
              <TabsTab value="value">Value</TabsTab>
              <TabsTab value="today">Today</TabsTab>
              <TabsTab value="name">Name</TabsTab>
            </TabsList>
          </Tabs>
        }
      />
      <div className="grid">
        {holdings.map((holding) => (
          <HoldingRow
            key={holding.stock.symbol}
            symbol={holding.stock.symbol}
            name={holding.stock.name}
            shares={holding.shares}
            value={holding.value}
            weight={holding.weight}
            change={holding.stock.change}
            onClick={opens(holding.stock.name)}
          />
        ))}
        <CashHoldingRow value={CASH} weight={(CASH / TOTAL) * 100} onClick={opens("Add cash")} />
      </div>
    </section>
  )
}

function Profit({ amount }: { readonly amount: number }) {
  const tone = amount > 0 ? "text-gain" : amount < 0 ? "text-loss" : "text-g-500"
  return <b className={`text-body-sm font-semibold tabular-nums ${tone}`}>{formatChange(amount)}</b>
}

/** What each stock and each agent added to your results, biggest first. */
export function ContributionsCard() {
  return (
    <section aria-labelledby="kit-contributions-title" className="overflow-hidden rounded-lg bg-white shadow-e2">
      <ListCardHeader id="kit-contributions-title" title="By stock and agent" />
      <ul className="grid">
        {STOCK_LINES.map((line) => (
          <li key={line.symbol} className="border-b border-g-100 last:border-b-0 [&>*]:border-b-0">
            <StockRow
              symbol={line.symbol}
              name={line.name}
              detail={line.detail}
              trailing={<Profit amount={line.profit} />}
              href="#by-stock-and-agent"
            />
          </li>
        ))}
        {AGENT_LINES.map((line) => (
          <li key={line.id} className="border-b border-g-100 last:border-b-0">
            <a
              href="#by-stock-and-agent"
              className="flex items-center gap-3 px-4 py-3 transition-colors duration-fast ease-brand hover:bg-g-50 focus-visible:shadow-[inset_0_0_0_2px_var(--color-blue)] focus-visible:outline-none"
            >
              {/* As wide as a stock row's chip, so every name in the list starts at one edge. */}
              <span className="flex w-12 shrink-0">
                <AgentAvatar seed={line.id} size="sm" />
              </span>
              <span className="grid min-w-0 flex-1 gap-px">
                <b className="truncate text-body-sm font-[550]">{line.name}</b>
                <span className="text-label-sm text-g-500 tabular-nums">{line.detail}</span>
              </span>
              <Profit amount={line.profit} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** How your money is split between stocks and cash; `targets` adds the mix an agent keeps for you. */
export function MixCard({ targets = false }: { readonly targets?: boolean }) {
  const TARGETS: Readonly<Record<string, number>> = { NVDA: 25, AAPL: 20, MSFT: 20, GOOGL: 15, TSLA: 10, cash: 10 }
  const slices = [
    ...HOLDINGS.map((holding) => ({ id: holding.stock.symbol, label: holding.stock.name, current: holding.weight })),
    { id: "cash", label: "Cash", current: (CASH / TOTAL) * 100 }
  ].map((slice) => {
    const target = TARGETS[slice.id]
    return targets && target !== undefined ? { ...slice, target } : slice
  })

  return (
    <section className="grid content-start gap-3 rounded-lg bg-white px-5 py-[18px] shadow-e2">
      <b className="text-[14.5px] font-semibold tracking-[-0.01em]">Your mix</b>
      <AllocationDonut slices={slices} />
    </section>
  )
}
