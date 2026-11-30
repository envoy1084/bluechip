// The activity page as the web app lays it out (`features/activity/screens/ActivityScreen.tsx`): filters, the period's
// totals, then the items by day, each opening its details; older ones page by page.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { KitSection } from "../../../kit/Page.tsx"
import { AppScreen, IllustratedEmpty, LoadProblem } from "../money/AppScreen.tsx"
import { ScreenSwitch } from "../money/ScreenSwitch.tsx"
import { ActivityDetailsSheet } from "./ActivityDetails.tsx"
import { ActivityEntry } from "./ActivityEntry.tsx"
import {
  ActivityFilters,
  ActivitySummary,
  ActivitySummarySkeleton,
  type Kind,
  ListSkeleton,
  type Period
} from "./ActivityParts.tsx"
import { ACTIVITY, type ExampleActivity } from "./examples.ts"

const LIST = "overflow-hidden rounded-lg bg-white shadow-e2"

/** The list by day, each item opening the real details sheet. */
export function ActivityList(
  { items, more = false }: { readonly items: ReadonlyArray<ExampleActivity>; readonly more?: boolean }
) {
  const [selected, setSelected] = useState<ExampleActivity | undefined>(undefined)
  const days = [...new Set(items.map((item) => item.day))]

  return (
    <div className={LIST}>
      {days.map((day) => (
        <section key={day} aria-label={day}>
          <h2 className="border-b border-g-100 bg-g-50/70 px-5 py-2 text-caption font-semibold text-g-500">{day}</h2>
          <ul>
            {items.filter((item) => item.day === day).map((item) => (
              <ActivityEntry
                key={item.id}
                item={item}
                onOpen={() => setSelected(item)}
              />
            ))}
          </ul>
        </section>
      ))}
      {more ?
        (
          <div className="grid border-t border-g-100 p-2.5">
            <Button variant="ghost" size="sm">Show older activity</Button>
          </div>
        ) :
        null}
      <ActivityDetailsSheet item={selected} onClose={() => setSelected(undefined)} />
    </div>
  )
}

/** The loaded page, its filters working on the example's items. */
function LoadedActivity({ phone, startEmpty = false }: { readonly phone: boolean; readonly startEmpty?: boolean }) {
  const [kind, setKind] = useState<Kind>(startEmpty ? "cash" : "all")
  const [period, setPeriod] = useState<Period>(startEmpty ? "7d" : "30d")
  const items = startEmpty && kind === "cash" && period === "7d" ?
    [] :
    ACTIVITY.filter((item) => kind === "all" || (kind === "trades") === (item.lead._tag === "stock"))

  return (
    <AppScreen title="Activity" sub="Every trade, and every dollar in and out" phone={phone}>
      <ActivityFilters kind={kind} period={period} onKind={setKind} onPeriod={setPeriod} />
      {items.length === 0 ?
        (
          <div className="rounded-lg bg-white shadow-e2">
            <IllustratedEmpty
              illustration="empty-inbox"
              title="Nothing here yet"
              size={120}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setKind("all")
                    setPeriod("all")
                  }}
                >
                  Show all activity
                </Button>
              }
            >
              Try another type or a longer period.
            </IllustratedEmpty>
          </div>
        ) :
        (
          <>
            <ActivitySummary kind={kind} partial />
            <ActivityList items={items} more />
          </>
        )}
    </AppScreen>
  )
}

export function ActivityScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Every trade, deposit and withdrawal, filtered by type and period: the period's totals, then the items by day, each opening its details (press one), older ones page by page."
      source="apps/web features/activity/screens/ActivityScreen.tsx"
      usedIn={["activity"]}
    >
      <ScreenSwitch
        states={[
          { label: "Loaded", render: (phone) => <LoadedActivity phone={phone} /> },
          { label: "Filter came back empty", render: (phone) => <LoadedActivity phone={phone} startEmpty /> },
          {
            label: "No activity yet",
            render: (phone) => (
              <AppScreen title="Activity" sub="Every trade, and every dollar in and out" phone={phone}>
                <div className="rounded-lg bg-white shadow-e2">
                  <IllustratedEmpty
                    illustration="empty-inbox"
                    title="No activity yet"
                    size={120}
                    action={
                      <Button variant="secondary" size="sm">
                        <Icon name="plus" size={14} />Add cash
                      </Button>
                    }
                  >
                    Your trades, deposits and withdrawals show up here.
                  </IllustratedEmpty>
                </div>
              </AppScreen>
            )
          },
          {
            label: "Loading",
            render: (phone) => (
              <AppScreen title="Activity" sub="Every trade, and every dollar in and out" phone={phone}>
                <ActivityFilters kind="all" period="7d" onKind={() => {}} onPeriod={() => {}} />
                <ActivitySummarySkeleton />
                <div className={LIST}>
                  <ListSkeleton />
                </div>
              </AppScreen>
            )
          },
          {
            label: "Didn't load",
            render: (phone) => (
              <AppScreen title="Activity" sub="Every trade, and every dollar in and out" phone={phone}>
                <ActivityFilters kind="all" period="7d" onKind={() => {}} onPeriod={() => {}} />
                <div className={LIST}>
                  <LoadProblem what="your activity" size="sm" />
                </div>
              </AppScreen>
            )
          }
        ]}
      />
    </KitSection>
  )
}
