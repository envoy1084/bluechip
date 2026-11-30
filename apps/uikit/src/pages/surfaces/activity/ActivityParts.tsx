// The activity page's filters (`ActivityFilters.tsx`, on the web app's `FilterTabs`), the period's totals
// (`ActivitySummary.tsx`) and the list while it loads.
import { StatGrid, StatTile } from "@bluechip/ui/bluechip/stat-tile"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Tabs, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { SUMMARY } from "./examples.ts"

export type Kind = "all" | "trades" | "cash"
export type Period = "7d" | "30d" | "all"

const KINDS: ReadonlyArray<{ readonly value: Kind; readonly label: string; readonly icon: IconName }> = [
  { value: "all", label: "All", icon: "activity" },
  { value: "trades", label: "Trades", icon: "chart-line" },
  { value: "cash", label: "Cash", icon: "cash" }
]

const PERIODS: ReadonlyArray<{ readonly value: Period; readonly label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" }
]

/** Which activity to list: its type on the left, how far back on the right. */
export function ActivityFilters({ kind, period, onKind, onPeriod }: {
  readonly kind: Kind
  readonly period: Period
  readonly onKind: (kind: Kind) => void
  readonly onPeriod: (period: Period) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <Tabs
        variant="segmented"
        value={kind}
        onValueChange={(next) => onKind(KINDS.find((each) => each.value === next)?.value ?? "all")}
        className="w-auto"
      >
        <TabsList
          aria-label="Filter by type"
          className="max-w-full [&_[role=tab]]:h-[30px] [&_[role=tab]]:gap-1.5 [&_[role=tab]]:px-3 [&_[role=tab]]:text-label-sm"
        >
          {KINDS.map((option) => (
            <TabsTab key={option.value} value={option.value}>
              <Icon name={option.icon} size={14} />
              {option.label}
            </TabsTab>
          ))}
        </TabsList>
      </Tabs>
      <Select
        items={PERIODS}
        value={period}
        onValueChange={(value) => onPeriod(PERIODS.find((each) => each.value === value)?.value ?? "7d")}
      >
        <SelectTrigger size="sm" aria-label="Period" className="w-[160px] bg-white">
          <span className="flex items-center gap-1.5">
            <Icon name="calendar" size={14} className="text-g-500" />
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {PERIODS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

const CARD = "grid gap-3 rounded-lg bg-white px-5 py-4 shadow-e2"

/** The period at a glance; while older pages wait (`partial`), it says it counts only what's shown. */
export function ActivitySummary({ kind, partial = false }: { readonly kind: Kind; readonly partial?: boolean }) {
  return (
    <section aria-label="Summary" className={CARD}>
      <StatGrid className="sm:grid-cols-[repeat(auto-fit,minmax(110px,1fr))]">
        {SUMMARY[kind].map((tile) => (
          <StatTile key={tile.label} label={tile.label} value={tile.value} detail={tile.detail} />
        ))}
      </StatGrid>
      {partial ?
        (
          <p className="border-t border-g-100 pt-2.5 text-label-sm text-g-500">
            Counts what's listed below. Show older activity to count the rest.
          </p>
        ) :
        null}
    </section>
  )
}

export function ActivitySummarySkeleton() {
  return (
    <div aria-busy className={CARD}>
      <SkeletonBlock className="h-12 w-full" />
    </div>
  )
}

export function ListSkeleton() {
  return (
    <div aria-busy className="grid gap-4 px-5 py-4">
      {[0, 1, 2].map((row) => (
        <div key={row} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5">
          <SkeletonBlock className="size-[34px] rounded-md" />
          <div className="grid gap-2">
            <SkeletonBlock className="h-4 w-2/3" />
            <SkeletonBlock className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
