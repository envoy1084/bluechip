// The activity page's parts one by one, each in its place, its states switched in place.
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { OverlayHead } from "../money/AppScreen.tsx"
import { ActivityDetailsSheet, ActivityFacts, detailsLine } from "./ActivityDetails.tsx"
import { ActivityEntry } from "./ActivityEntry.tsx"
import { ActivityFilters, ActivitySummary, ActivitySummarySkeleton, type Kind, type Period } from "./ActivityParts.tsx"
import { ACTIVITY, type ExampleActivity } from "./examples.ts"

const byId = (id: string): ExampleActivity => ACTIVITY.find((item) => item.id === id) ?? ACTIVITY[0]!

function Filters() {
  const [kind, setKind] = useState<Kind>("all")
  const [period, setPeriod] = useState<Period>("7d")
  return <ActivityFilters kind={kind} period={period} onKind={setKind} onPeriod={setPeriod} />
}

function Entry({ id }: { readonly id: string }) {
  return (
    <InContext>
      <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
        <ActivityEntry item={byId(id)} />
      </ul>
    </InContext>
  )
}

function Details({ id }: { readonly id: string }) {
  const item = byId(id)
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <InContext frame="sheet">
        <OverlayHead title={item.title} description={detailsLine(item)} />
        <ActivityFacts item={item} />
      </InContext>
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        Open it as the sheet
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
        purpose="Which activity to list: its type (All, Trades, Cash) as segmented tabs on the left, how far back as a select on the right."
        source="@bluechip/ui/components/tabs"
        usedIn={["activity"]}
      >
        <InContext>
          <Filters />
        </InContext>
        <UsageNote
          when="Over the list, once there is any activity at all: an account with none has nothing to filter. Changing either starts the list from its first page."
          copy={["Last 7 days, Last 30 days, All time."]}
        />
      </KitSection>

      <KitSection
        name="Activity summary"
        purpose="The period at a glance: what was bought and sold and the cash that came and went, counting only what finished."
        source="@bluechip/ui/bluechip/stat-tile"
        usedIn={["activity", "agents", "automations"]}
      >
        <StateSwitch
          states={[
            {
              label: "All",
              render: () => (
                <InContext>
                  <ActivitySummary kind="all" />
                </InContext>
              )
            },
            {
              label: "Trades",
              render: () => (
                <InContext>
                  <ActivitySummary kind="trades" />
                </InContext>
              )
            },
            {
              label: "Cash",
              render: () => (
                <InContext>
                  <ActivitySummary kind="cash" />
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
        <UsageNote
          when="StatGrid of StatTiles, over the list. A trade on its way or one that didn't go through moved nothing yet, so it isn't counted."
          copy={[
            "A tile with nothing in it says \"None\" over \"In this period\", never $0.00.",
            "\"$150.00\" over \"1 buy\"."
          ]}
        />
      </KitSection>

      <KitSection
        name="Activity item"
        purpose="One trade, deposit or withdrawal: what leads it (the stock's chip, or a chip stack in and a paper plane out), what happened with its status and time, who sent it, a filled trade's facts, or calmly what went wrong and that nothing moved."
        source="apps/web components/TradeRow.tsx"
        usedIn={["activity", "agents"]}
      >
        <StateSwitch
          states={[
            { label: "Filled", render: () => <Entry id="t-nvda" /> },
            { label: "An agent's, on its way", render: () => <Entry id="t-aapl" /> },
            { label: "Didn't go through", render: () => <Entry id="t-tsla" /> },
            { label: "Deposit", render: () => <Entry id="d-2000" /> },
            { label: "Withdrawal on its way", render: () => <Entry id="w-250" /> },
            { label: "Deposit didn't land", render: () => <Entry id="d-500" /> }
          ]}
        />
        <UsageNote
          when="Under its day's heading (Today, Yesterday, then the date). The whole row is one button opening its details; a failed one is tinted red."
          copy={[
            "\"Bought $150.00 of Nvidia\", \"Buying $92.95 of Apple\", \"Sell $200.78 of Tesla\" when it didn't go through.",
            "\"Added $2,000.00\", \"Withdrew $250.00\", \"Deposit of $500.00\".",
            "\"Base didn't take this trade.\" then \"Nothing was sold. Your stocks are where they were.\""
          ]}
        />
      </KitSection>

      <KitSection
        name="Activity details"
        purpose="Everything about one item, in a sheet from the right: a trade's amounts, shares, price and Chainlink's, the fair-price check, its status and transaction; a transfer's amount, address (with copy), status and transaction."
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
          when="Opened by pressing an item; focus goes to its title and back to the row on close. A filled trade says who sent it and when under the title."
          copy={[
            "\"You, today at 15:42\".",
            "\"Not on Base yet\" until there's a transaction.",
            "\"$92.95 (quoted)\" until it fills."
          ]}
        />
      </KitSection>

      <KitSection
        name="Status pill"
        purpose="Where something stands, in a word or two with its colour: a trade in its intent's words, a deposit or withdrawal in its transfer's."
        source="@bluechip/ui/bluechip/status-pill"
        usedIn={["activity", "portfolio", "stocks", "agents", "automations", "intents", "settings"]}
      >
        <InContext>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone="positive">Filled</StatusPill>
            <StatusPill tone="pending">Sending</StatusPill>
            <StatusPill tone="pending">Needs your approval</StatusPill>
            <StatusPill tone="attention">Waiting</StatusPill>
            <StatusPill tone="negative">Didn't go through</StatusPill>
            <StatusPill tone="neutral">Timed out</StatusPill>
            <StatusPill tone="positive">Arrived</StatusPill>
            <StatusPill tone="pending">On its way</StatusPill>
            <StatusPill tone="positive" icon="check-circle">Live</StatusPill>
          </div>
        </InContext>
        <UsageNote
          when="Every state, everywhere: its words come from one map per concept in the web app (intentStatus, activityText, agentState, automationWords), never written at the call."
          props={[
            ["tone", "positive, pending, attention, negative, neutral or info."],
            ["icon / dot", "So the state reads without colour too; a live dot breathes."]
          ]}
        />
      </KitSection>
    </>
  )
}
