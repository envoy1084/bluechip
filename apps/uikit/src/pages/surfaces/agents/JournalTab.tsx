// An agent's History tab (`features/agents/components/detail/journal/`): its trades (drawn as the activity page's
// rows, `features/activity/components/IntentEntry.tsx`, `UnsentEntry.tsx`), its automations' runs and each change to
// its rules, newest first by day, filtered by kind.
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { Fragment, type ReactNode, useState } from "react"
import { ActivityEntry } from "../activity/ActivityEntry.tsx"
import { ACTIVITY } from "../activity/examples.ts"
import type { ExampleAgent } from "./examples.ts"
import { DayHeading, TradeRow, WhoChip, Why } from "./parts.tsx"
import { useRetry } from "./useRetry.ts"

type Filter = "all" | "trades" | "automations" | "rules"

const FILTERS: ReadonlyArray<{ readonly value: Filter; readonly label: string }> = [
  { value: "all", label: "All" },
  { value: "trades", label: "Trades" },
  { value: "automations", label: "Automations" },
  { value: "rules", label: "Rules" }
]

const EMPTY_FILTER: Readonly<Record<Exclude<Filter, "all">, { readonly title: string; readonly description: string }>> =
  {
    trades: {
      title: "No trades yet",
      description: "Each trade it's asked for shows here, with what its rules decided."
    },
    automations: {
      title: "No automation runs yet",
      description: "Each time one of its automations runs, it shows here."
    },
    rules: { title: "No rule changes yet", description: "Each time its rules are changed or renewed, it shows here." }
  }

/** One line of the history, and the kind its filter counts it by. */
interface Line {
  readonly id: string
  readonly day: string
  readonly kind: Exclude<Filter, "all">
  readonly render: (agent: ExampleAgent) => ReactNode
}

/** A trade waiting on its turn: Cancel trade takes it out of line. */
function WaitingTrade({ agent }: { readonly agent: ExampleAgent }) {
  const [cancelled, setCancelled] = useState(false)
  return (
    <TradeRow
      lead={<TickerChip aria-hidden symbol="MSFT" size="md" className="mt-0.5 self-start" />}
      title="Buy $50.00 of Microsoft"
      status={cancelled ? { label: "Cancelled", tone: "neutral" } : { label: "Waiting", tone: "attention" }}
      time="13:58"
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
        <WhoChip agent={agent} />
      </span>
      {cancelled ? null : (
        <>
          <WaitingNote reason="prices" retryAt="14:30" detail="Markets are closed, and it waits for them to open." />
          <span className="mt-1">
            <Button variant="secondary" size="sm" onClick={() => setCancelled(true)}>Cancel trade</Button>
          </span>
        </>
      )}
    </TradeRow>
  )
}

const LINES: ReadonlyArray<Line> = [
  {
    id: "approve",
    day: "Today",
    kind: "trades",
    render: (agent) => (
      <TradeRow
        lead={<TickerChip aria-hidden symbol="NVDA" size="md" className="mt-0.5 self-start" />}
        title="Buy $150.00 of Nvidia"
        status={{ label: "Needs your approval", tone: "pending" }}
        time="14:32"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
          <WhoChip agent={agent} />
        </span>
        <span className="mt-1">
          <Button size="sm">
            <Icon name="face-id" size={14} />Review and approve
          </Button>
        </span>
      </TradeRow>
    )
  },
  { id: "waiting", day: "Today", kind: "trades", render: (agent) => <WaitingTrade agent={agent} /> },
  {
    id: "run",
    day: "Today",
    kind: "automations",
    render: () => (
      <TradeRow
        lead={<IllustrationTile name="newspaper" />}
        title="Chip news check"
        status={{ label: "Asked you", tone: "pending" }}
        time="11:05"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
          <WhoChip source="automation" />
          <span className="min-w-0">Runs when there's a story about Nvidia or AMD</span>
        </span>
        <Why>The story was bad news, so it proposed a sale for your Face ID.</Why>
        <span className="mt-0.5 grid gap-2 rounded-[10px] px-3 py-2.5 surface-well">
          <span className="grid gap-0.5">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm">
              <Icon name="scales" size={13} className="shrink-0 text-g-500" />
              <span className="min-w-0 font-semibold text-g-800">Judged “AMD cuts its data center outlook”</span>
              <StatusPill tone="positive">Yes, 82% sure</StatusPill>
            </span>
            <span className="pl-[21px] text-label-sm text-g-600">
              A lower outlook from its largest segment is material for the stock.
            </span>
          </span>
        </span>
      </TradeRow>
    )
  },
  {
    id: "limited",
    day: "Today",
    kind: "trades",
    render: (agent) => (
      <TradeRow
        lead={<TickerChip aria-hidden symbol="AAPL" size="md" className="mt-0.5 self-start" />}
        title="Buy $40.00 of Apple"
        status={{ label: "Blocked", tone: "negative" }}
        time="11:20"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
          <WhoChip agent={agent} />
        </span>
        <LimitNotice
          title="No more agent trades today"
          resetsAt="01:00"
          action={<Button variant="secondary" size="sm">See your plan</Button>}
        >
          Your plan's limit of 500 agent trades a day is reached.
        </LimitNotice>
      </TradeRow>
    )
  },
  {
    id: "blocked",
    day: "Today",
    kind: "trades",
    render: (agent) => (
      <TradeRow
        lead={<TickerChip aria-hidden symbol="AMD" size="md" className="mt-0.5 self-start" />}
        title="Sell 0.5 shares of AMD"
        status={{ label: "Blocked", tone: "negative" }}
        time="09:41"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
          <WhoChip agent={agent} />
          <span className="min-w-0">Blocked by Fair price. The pool is 1.4% from Chainlink's price.</span>
        </span>
      </TradeRow>
    )
  },
  {
    id: "filled",
    day: "Yesterday",
    kind: "trades",
    render: () => <ActivityEntry item={ACTIVITY[0]!} onOpen={() => toast("Opens its details, as on Activity")} />
  },
  {
    id: "changed",
    day: "Yesterday",
    kind: "rules",
    render: (agent) => (
      <TradeRow lead={<IllustrationTile name="fence" />} title="Rules changed" time="10:12">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-600">
          <WhoChip source="owner">You</WhoChip>
          <span className="min-w-0">Most at once tighter, Max in one stock added, until 22 Feb.</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {agent.stocks.map((symbol) => <TickerChip key={symbol} symbol={symbol} size="sm" />)}
        </span>
      </TradeRow>
    )
  },
  {
    id: "locked",
    day: "Mon 24 Nov",
    kind: "rules",
    render: (agent) => (
      <TradeRow lead={<IllustrationTile name="lock" />} title="Rules locked with Face ID" time="09:00">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-600">
          <WhoChip source="assistant">Assistant, signed by you</WhoChip>
          <span className="min-w-0">Its first rules, until 22 Feb.</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {agent.stocks.map((symbol) => <TickerChip key={symbol} symbol={symbol} size="sm" />)}
        </span>
      </TradeRow>
    )
  }
]

/** The history's days, filtered; older entries come a page at a time. */
function Lines({ agent, filter, lines }: {
  readonly agent: ExampleAgent
  readonly filter: Filter
  readonly lines: ReadonlyArray<Line>
}) {
  const [older, setOlder] = useState(false)
  const loaded = older ? lines : lines.filter((line) => line.day !== "Mon 24 Nov")
  const shown = loaded.filter((line) => filter === "all" || line.kind === filter)
  const days = [...new Set(shown.map((line) => line.day))].map((day) =>
    [day, shown.filter((line) => line.day === day)] as const
  )

  return (
    <>
      {shown.length === 0 && filter !== "all" ?
        (
          <IllustratedEmpty illustration="notebook" variant="plain" compact title={EMPTY_FILTER[filter].title}>
            {EMPTY_FILTER[filter].description}
          </IllustratedEmpty>
        ) :
        null}
      {days.map(([day, dayLines]) => (
        <section key={day} aria-label={day}>
          <DayHeading>{day}</DayHeading>
          <ul>
            {dayLines.map((line) => <Fragment key={line.id}>{line.render(agent)}</Fragment>)}
          </ul>
        </section>
      ))}
      {older ? null : (
        <div className="grid border-t border-g-100 p-2.5">
          <Button variant="ghost" size="sm" onClick={() => setOlder(true)}>Show older entries</Button>
        </div>
      )}
    </>
  )
}

/** The tab in one of its states, filtered by kind; `only` keeps one kind of line, to show a filter with none. */
export function JournalTab({ agent, state: initial, only }: {
  readonly agent: ExampleAgent
  readonly state: "loaded" | "loading" | "empty" | "error"
  readonly only?: Exclude<Filter, "all">
}) {
  const [filter, setFilter] = useState<Filter>("all")
  const [state, retry] = useRetry(initial, "loading", "loaded")
  const lines = only === undefined ? LINES : LINES.filter((line) => line.kind === only)
  const counted = state === "loaded" ? lines : []

  return (
    <section aria-labelledby={`history-${agent.id}`} className="grid content-start gap-3">
      <SectionHeader
        id={`history-${agent.id}`}
        level="h3"
        title="History"
        description="Everything it did and why: its trades, its automations' runs and each change to its rules."
        actions={
          <FilterTabs
            label="Show"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((option) => ({
              ...option,
              ...(option.value === "all" ?
                {} :
                { count: counted.filter((line) => line.kind === option.value).length })
            }))}
          />
        }
      />
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        {state === "loading" ?
          (
            <div aria-busy className="grid gap-3 p-[18px]">
              {["a", "b", "c"].map((key) => <SkeletonBlock key={key} className="h-12 w-full" />)}
            </div>
          ) :
          state === "error" ?
          <LoadProblem what="its history" size="sm" onRetry={retry} /> :
          state === "empty" ?
          (
            <IllustratedEmpty illustration="notebook" title="Nothing yet">
              {agent.name}'s trades, its automations' runs and each change to its rules show up here as they happen.
            </IllustratedEmpty>
          ) :
          <Lines agent={agent} filter={filter} lines={lines} />}
      </div>
    </section>
  )
}
