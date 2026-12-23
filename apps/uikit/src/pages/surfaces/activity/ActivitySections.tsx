// The activity page's parts: its filters, the period's totals, one item, and its details.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { toast } from "@bluechip/ui/components/toast"
import { type ReactNode, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AddCashButton } from "../funding/AddCash.tsx"
import { OverlayHead } from "../money/OverlayHead.tsx"
import { ActivityDetailsSheet, ActivityFacts, detailsLine } from "./ActivityDetails.tsx"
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

const byId = (id: string): ExampleActivity => ACTIVITY.find((item) => item.id === id) ?? ACTIVITY[0]!

function Filters() {
  const [kind, setKind] = useState<Kind>("all")
  const [period, setPeriod] = useState<Period>("7d")
  return (
    <InContext>
      <ActivityFilters kind={kind} period={period} onKind={setKind} onPeriod={setPeriod} />
    </InContext>
  )
}

/** One item, opening its details sheet when pressed; `footer` follows it, as older pages follow the list. */
function Entry({ id, footer }: { readonly id: string; readonly footer?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const item = byId(id)
  return (
    <InContext>
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        <ul>
          <ActivityEntry item={item} onOpen={() => setOpen(true)} />
        </ul>
        {footer}
      </div>
      <ActivityDetailsSheet item={open ? item : undefined} onClose={() => setOpen(false)} />
    </InContext>
  )
}

/** The empty list: where activity will show, or, with activity under another filter, the way to it. */
function Empty({ filtered }: { readonly filtered: boolean }) {
  return (
    <InContext>
      <div className="rounded-lg bg-white shadow-e2">
        <IllustratedEmpty
          illustration="empty-inbox"
          title={filtered ? "Nothing here yet" : "No activity yet"}
          size={120}
          action={filtered ?
            (
              <Button variant="secondary" size="sm" onClick={() => toast("Shows every type and period")}>
                Show all activity
              </Button>
            ) :
            <AddCashButton />}
        >
          {filtered ? "Try another type or a longer period." : "Your trades, deposits and withdrawals show up here."}
        </IllustratedEmpty>
      </div>
    </InContext>
  )
}

const OLDER = (
  <div className="grid border-t border-g-100 p-2.5">
    <Button variant="ghost" size="sm" onClick={() => toast("Loads the next page")}>Show older activity</Button>
  </div>
)

function Details({ id }: { readonly id: string }) {
  const item = byId(id)
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <InContext frame="sheet" className="grid gap-4">
        <OverlayHead title={item.title} description={detailsLine(item)} />
        <ActivityFacts item={item} />
      </InContext>
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        Open the sheet
      </Button>
      <ActivityDetailsSheet item={open ? item : undefined} onClose={() => setOpen(false)} />
    </div>
  )
}

export function ActivitySections() {
  return (
    <>
      <KitSection
        name="Activity filters"
        purpose="Which activity to list, and how far back."
        source="@bluechip/ui/bluechip/filter-tabs"
        usedIn={["activity", "agents", "automations"]}
      >
        <Filters />
        <UsageNote
          when="Props"
          props={[["options", "Each value, label, icon and count; a count of 0 is hidden."], [
            "warn",
            "An amber count."
          ]]}
        />
      </KitSection>

      <KitSection
        name="Activity summary"
        purpose="The period's totals, counting only what finished."
        source="@bluechip/ui/bluechip/stat-tile"
        usedIn={["activity", "agents", "automations"]}
      >
        <StateSwitch
          states={[
            {
              label: "Totals",
              render: () => (
                <InContext>
                  <ActivitySummary kind="all" />
                </InContext>
              )
            },
            {
              label: "Older pages left",
              render: () => (
                <InContext>
                  <ActivitySummary kind="all" partial />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <ActivitySummarySkeleton />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["An empty tile says \"None\", never $0.00.", "\"$150.00\" over \"1 buy\"."]} />
      </KitSection>

      <KitSection
        name="Activity item"
        purpose="One trade, deposit or withdrawal. Press it."
        source="apps/web components/TradeRow.tsx"
        usedIn={["activity", "agents"]}
      >
        <StateSwitch
          states={[
            { label: "Filled", render: () => <Entry id="t-nvda" /> },
            { label: "Sending", render: () => <Entry id="t-aapl" /> },
            { label: "Waiting", render: () => <Entry id="t-msft-wait" /> },
            { label: "Blocked by a rule", render: () => <Entry id="t-amzn-rule" /> },
            { label: "Stopped by your plan", render: () => <Entry id="t-crcl-limit" /> },
            { label: "Didn't go through", render: () => <Entry id="t-tsla" /> },
            { label: "Deposit", render: () => <Entry id="d-2000" /> },
            { label: "Deposit didn't land", render: () => <Entry id="d-500" /> },
            { label: "Withdrawal", render: () => <Entry id="w-250" /> },
            { label: "To a name", render: () => <Entry id="w-1200" /> },
            { label: "Older pages", render: () => <Entry id="t-msft" footer={OLDER} /> },
            {
              label: "Older didn't load",
              render: () => (
                <Entry
                  id="t-msft"
                  footer={
                    <LoadProblem
                      what="your older activity"
                      onRetry={() => toast("Trying again")}
                      size="sm"
                      className="rounded-none border-t border-g-100 first:border-t-0"
                    />
                  }
                />
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <ListSkeleton />
                  </div>
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                    <LoadProblem
                      what="your activity"
                      onRetry={() => toast("Trying again")}
                      size="sm"
                      className="rounded-none border-t border-g-100 first:border-t-0"
                    />
                  </div>
                </InContext>
              )
            },
            { label: "None yet", render: () => <Empty filtered={false} /> },
            { label: "None in this filter", render: () => <Empty filtered /> }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={[
            "\"Bought $150.00 of Nvidia\", \"Buying $92.95 of Apple\".",
            "\"Base turned this trade down.\"",
            "A trade not sent yet says why it waits, or the rule or the plan's limit that stopped it, and opens nothing."
          ]}
        />
      </KitSection>

      <KitSection
        name="Activity details"
        purpose="Everything about one item, in a sheet."
        source="@bluechip/ui/components/sheet"
        usedIn={["activity"]}
      >
        <StateSwitch
          states={[
            { label: "Filled trade", render: () => <Details id="t-nvda" /> },
            { label: "Trade on its way", render: () => <Details id="t-aapl" /> },
            { label: "Deposit", render: () => <Details id="d-2000" /> },
            { label: "Withdrawal", render: () => <Details id="w-250" /> },
            { label: "To a name", render: () => <Details id="w-1200" /> }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={["\"You, today at 15:42\".", "\"Not on Base yet\" until there's a transaction."]}
        />
      </KitSection>
    </>
  )
}
