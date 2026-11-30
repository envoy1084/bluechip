// The activity page's parts: its filters, the period's totals, one item, and its details.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { Button } from "@bluechip/ui/components/button"
import { useState } from "react"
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

/** One item, opening its details sheet when pressed. */
function Entry({ id }: { readonly id: string }) {
  const [open, setOpen] = useState(false)
  const item = byId(id)
  return (
    <InContext>
      <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
        <ActivityEntry item={item} onOpen={() => setOpen(true)} />
      </ul>
      <ActivityDetailsSheet item={open ? item : undefined} onClose={() => setOpen(false)} />
    </InContext>
  )
}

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
            { label: "Stopped by your plan", render: () => <Entry id="t-crcl-limit" /> },
            { label: "Didn't go through", render: () => <Entry id="t-tsla" /> },
            { label: "Deposit", render: () => <Entry id="d-2000" /> },
            { label: "Withdrawal", render: () => <Entry id="w-250" /> },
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
              label: "None yet",
              render: () => (
                <InContext>
                  <div className="rounded-lg bg-white shadow-e2">
                    <IllustratedEmpty
                      illustration="empty-inbox"
                      title="No activity yet"
                      size={120}
                      action={<AddCashButton />}
                    >
                      Your trades, deposits and withdrawals show up here.
                    </IllustratedEmpty>
                  </div>
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={[
            "\"Bought $150.00 of Nvidia\", \"Buying $92.95 of Apple\".",
            "\"Base didn't take this trade.\" then what didn't move."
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
            { label: "Withdrawal", render: () => <Details id="w-250" /> }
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
