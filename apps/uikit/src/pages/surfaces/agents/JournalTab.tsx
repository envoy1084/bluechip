// An agent's Journal tab (`features/agents/components/detail/journal/`): what it did and why, newest first by day.
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { useState } from "react"
import type { ExampleAgent } from "./examples.ts"
import { DayHeading, Decided, TradeRow, WhoChip, Why } from "./parts.tsx"
import { useRetry } from "./useRetry.ts"

const FILTERS = [
  { value: "all", label: "All" },
  { value: "trades", label: "Trades", count: 3 },
  { value: "automations", label: "Runs", count: 1 },
  { value: "rules", label: "Rules", count: 1 }
] as const

type Filter = (typeof FILTERS)[number]["value"]

/** The journal's lines for one example day and the one before it. */
function Lines({ agent, filter }: { readonly agent: ExampleAgent; readonly filter: Filter }) {
  const shows = (kind: Filter) => filter === "all" || filter === kind
  const [older, setOlder] = useState(false)

  return (
    <>
      <section aria-label="Today">
        <DayHeading>Today</DayHeading>
        <ul>
          {shows("trades") ?
            (
              <TradeRow
                lead={<TickerChip symbol="NVDA" size="md" className="mt-0.5 self-start" />}
                title="Buy $150 of Nvidia"
                status={<StatusPill tone="pending">Asked for your approval</StatusPill>}
                time="14:32"
                tone="attention"
              >
                <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided>
                <Why>Nvidia fell 4% this morning and is under its target in your mix.</Why>
              </TradeRow>
            ) :
            null}
          {shows("automations") ?
            (
              <TradeRow
                lead={<IllustrationTile name="newspaper" />}
                title="Chip news check"
                status={<StatusPill tone="pending">Asked you</StatusPill>}
                time="11:05"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
                  <WhoChip source="automation" />
                  <span className="min-w-0">Runs when there's a story about Nvidia or AMD</span>
                </span>
                <Why>The story was bad news, so it proposed a sale for your Face ID.</Why>
                <span className="mt-0.5 grid gap-2 rounded-[10px] px-3 py-2.5 surface-well">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm">
                    <Icon name="scales" size={13} className="shrink-0 text-g-500" />
                    <span className="min-w-0 font-semibold text-g-800">Judged “AMD cuts its data center outlook”</span>
                    <StatusPill tone="positive">Yes, 82% sure</StatusPill>
                  </span>
                  <span className="pl-[21px] text-label-sm text-g-600">
                    A lower outlook from its largest segment is material for the stock.
                  </span>
                </span>
              </TradeRow>
            ) :
            null}
          {shows("trades") ?
            (
              <TradeRow
                lead={<TickerChip symbol="AMD" size="md" className="mt-0.5 self-start" />}
                title="Sell $80 of AMD"
                status={<StatusPill tone="negative">Blocked</StatusPill>}
                time="09:41"
                tone="failed"
              >
                <Decided icon="stop-sign" tone="loss">Fair price: the pool is 1.4% from Chainlink's price.</Decided>
                <span className="text-label-sm text-g-600">Nothing was sold. Your stocks are where they were.</span>
              </TradeRow>
            ) :
            null}
        </ul>
      </section>
      <section aria-label="Yesterday">
        <DayHeading>Yesterday</DayHeading>
        <ul>
          {shows("trades") ?
            (
              <TradeRow
                lead={<TickerChip symbol="AAPL" size="md" className="mt-0.5 self-start" />}
                title="Buy $60 of Apple"
                status={<StatusPill tone="positive">Filled</StatusPill>}
                time="15:20"
              >
                <Why>Apple was under its target after Tuesday's sale.</Why>
              </TradeRow>
            ) :
            null}
          {shows("rules") ?
            (
              <TradeRow lead={<IllustrationTile name="lock" />} title="Rules changed" time="10:12">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-600">
                  <WhoChip source="owner">You</WhoChip>
                  <span className="min-w-0">Trade size tighter, Max in one stock added, until 22 Feb.</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {agent.stocks.map((symbol) => <TickerChip key={symbol} symbol={symbol} size="sm" />)}
                </span>
                <a
                  href="#rule-changes"
                  className="inline-flex w-fit items-center gap-1 text-label-sm font-semibold text-blue"
                >
                  What changed<Icon name="arrow-right" size={13} />
                </a>
              </TradeRow>
            ) :
            null}
        </ul>
      </section>
      {older ?
        (
          <section aria-label="Mon 24 Nov">
            <DayHeading>Mon 24 Nov</DayHeading>
            <ul>
              <TradeRow
                lead={<TickerChip symbol="MSFT" size="md" className="mt-0.5 self-start" />}
                title="Buy $50 of Microsoft"
                status={<StatusPill tone="positive">Filled</StatusPill>}
                time="10:00"
              >
                <Why>Its Monday buy.</Why>
              </TradeRow>
            </ul>
          </section>
        ) :
        (
          <div className="grid border-t border-g-100 p-2.5">
            <Button variant="ghost" size="sm" onClick={() => setOlder(true)}>Show older entries</Button>
          </div>
        )}
    </>
  )
}

/** The tab in one of its states, filtered by kind. */
export function JournalTab({ agent, state: initial }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "loading" | "empty" | "error"
}) {
  const [filter, setFilter] = useState<Filter>("all")
  const [state, retry] = useRetry(initial, "loading", "loaded")

  return (
    <PageSection
      title="History"
      description="Everything it did and why: its trades, its automations' runs and each change to its rules."
      level="h3"
    >
      <FilterTabs label="Show" value={filter} onChange={setFilter} options={FILTERS} className="justify-self-start" />
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        {state === "loading" ?
          (
            <div aria-busy className="grid gap-3 p-[18px]">
              {["a", "b", "c"].map((key) => <SkeletonBlock key={key} className="h-12 w-full" />)}
            </div>
          ) :
          state === "error" ?
          <LoadProblem what="its journal" size="sm" onRetry={retry} /> :
          state === "empty" ?
          (
            <IllustratedEmpty illustration="notebook" variant="plain" title="Nothing written yet">
              What {agent.name} does, and why, shows up here.
            </IllustratedEmpty>
          ) :
          <Lines agent={agent} filter={filter} />}
      </div>
    </PageSection>
  )
}
