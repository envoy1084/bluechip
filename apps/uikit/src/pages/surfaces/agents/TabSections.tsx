// The agents page's sections for what its tabs show: trading with it, its trades in line, today's usage, the journal,
// its results, its trades and its rules over time.
import { LaneQueue, type LaneTrade } from "@bluechip/ui/bluechip/lane-queue"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ChangeRows, CHANGES } from "./ChangeRows.tsx"
import { KEEL, MONDAY, NIMBUS } from "./examples.ts"
import { AgentTrades } from "./HistoryTab.tsx"
import { JournalTab } from "./JournalTab.tsx"
import { ResultsTab } from "./ResultsTab.tsx"
import { DoneForToday, IN_LINE, RebalanceNow, TradeBox, TradeBoxWaiting } from "./TradeWithAgent.tsx"
import { UsageTab } from "./UsageTab.tsx"
import { useRetry } from "./useRetry.ts"

export function TradeWithAgentSection() {
  return (
    <KitSection
      name="Trade with this agent"
      purpose="One trade, decided by its rules as you type."
      source="@bluechip/ui/bluechip/order-preview"
      usedIn={["agents", "intents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Trade box",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBox agent={NIMBUS} />
              </InContext>
            )
          },
          {
            label: "Cash loading",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBoxWaiting failed={false} />
              </InContext>
            )
          },
          {
            label: "Cash didn't load",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBoxWaiting failed />
              </InContext>
            )
          },
          {
            label: "Rebalancer",
            render: () => (
              <InContext className="max-w-[460px]">
                <RebalanceNow agent={KEEL} />
              </InContext>
            )
          },
          {
            label: "Done for today",
            render: () => (
              <InContext className="max-w-[460px]">
                <DoneForToday agent={MONDAY} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "The button names the agent: “Ask Nimbus to buy”.",
          "An amount it can't ask for says why under the field, as the stock's trade box does."
        ]}
      />
    </KitSection>
  )
}

/** A line that didn't load, read again with Try again. */
function LaneRetry() {
  const [state, retry] = useRetry<"error" | "loading" | "ready">("error", "loading", "ready")
  return <LaneQueue agentName={NIMBUS.name} trades={IN_LINE} state={state} onRetry={retry} />
}

/** The line moving on: the first trade lands, the next goes out. */
function LaneDemo() {
  const [trades, setTrades] = useState<ReadonlyArray<LaneTrade>>(IN_LINE)

  const next = () =>
    setTrades((now) =>
      now.slice(1).map((trade, index) => index === 0 ? { id: trade.id, title: trade.title, status: "sending" } : trade)
    )

  return (
    <InContext className="grid max-w-[460px] gap-3">
      <LaneQueue agentName={NIMBUS.name} trades={trades} />
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={trades.length === 0} onClick={next}>
          <Icon name="check" size={14} />First one lands
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setTrades(IN_LINE)}>Start again</Button>
      </div>
    </InContext>
  )
}

export function TradesInLineSection() {
  return (
    <KitSection
      name="Trades in line"
      purpose="An agent's trades going out, one at a time."
      source="@bluechip/ui/bluechip/lane-queue"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          { label: "In line", render: () => <LaneDemo /> },
          {
            label: "Loading",
            render: () => (
              <InContext className="max-w-[460px]">
                <LaneQueue agentName={NIMBUS.name} trades={[]} state="loading" />
              </InContext>
            )
          },
          {
            label: "Didn't load",
            render: () => (
              <InContext className="max-w-[460px]">
                <LaneRetry />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[["trades", "In the order they go out, the one in flight first."], [
          "status",
          "sending, confirming, waiting or queued."
        ]]}
      />
    </KitSection>
  )
}

/** Today's usage with a control that spends, so the dial, the numbers and the bars move. */
function UsageDemo() {
  const [spent, setSpent] = useState(140)
  const [trades, setTrades] = useState(4)

  return (
    <InContext className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setSpent((now) => Math.min(250, now + 40))
            setTrades((now) => Math.min(12, now + 1))
          }}
        >
          <Icon name="plus" size={14} />A $40 trade
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setSpent(140)
            setTrades(4)
          }}
        >
          Start again
        </Button>
      </div>
      <UsageTab agent={NIMBUS} state="loaded" spent={spent} trades={trades} />
    </InContext>
  )
}

export function UsageSection() {
  return (
    <KitSection
      name="Today's usage"
      purpose="Room left today, against the clock."
      source="@bluechip/ui/bluechip/usage-meter"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          { label: "Room left", render: () => <UsageDemo /> },
          {
            label: "Used up",
            render: () => (
              <InContext>
                <UsageTab agent={MONDAY} state="used" />
              </InContext>
            )
          },
          {
            label: "Didn't load",
            render: () => (
              <InContext>
                <UsageTab agent={NIMBUS} state="error" />
              </InContext>
            )
          },
          {
            label: "Session ended",
            render: () => (
              <InContext>
                <UsageTab agent={NIMBUS} state="ended" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[
          ["variant", "bar (list cards, limit cards), ring, or dial (the hero)."],
          ["dayGone", "How much of the day has gone, 0 to 1."],
          ["compact", "The bar alone, beside its own words."]
        ]}
        copy={["Blue while there's room, amber from 80%, red when used up."]}
      />
    </KitSection>
  )
}

export function JournalSection() {
  return (
    <KitSection
      name="History"
      purpose="Everything it did and why: trades, runs and rule changes, newest first."
      source="@bluechip/ui/bluechip/filter-tabs"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={(["loaded", "empty", "error"] as const).map((state) => ({
          label: { loaded: "Written", empty: "Nothing yet", error: "Didn't load" }[state],
          render: () => (
            <InContext>
              <JournalTab agent={NIMBUS} state={state} />
            </InContext>
          )
        }))}
      />
    </KitSection>
  )
}

export function ResultsSection() {
  return (
    <KitSection
      name="Agent results"
      purpose="What it made, moved and cost."
      source="@bluechip/ui/bluechip/portfolio-chart"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Stock picker",
            render: () => (
              <InContext>
                <ResultsTab agent={NIMBUS} state="loaded" />
              </InContext>
            )
          },
          {
            label: "Rebalancer",
            render: () => (
              <InContext>
                <ResultsTab agent={KEEL} state="loaded" />
              </InContext>
            )
          },
          {
            label: "No results yet",
            render: () => (
              <InContext>
                <ResultsTab agent={NIMBUS} state="empty" />
              </InContext>
            )
          },
          {
            label: "Didn't load",
            render: () => (
              <InContext>
                <ResultsTab agent={NIMBUS} state="error" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="Copy" copy={["Gains green, losses red, nothing grey."]} />
    </KitSection>
  )
}

export function AgentTradesSection() {
  return (
    <KitSection
      name="Agent trades"
      purpose="Every trade it was asked for, and how it ended."
      source="@bluechip/ui/bluechip/route-breakdown"
      usedIn={["agents", "intents"]}
    >
      <StateSwitch
        states={(["loaded", "empty", "error"] as const).map((state) => ({
          label: { loaded: "Trades", empty: "No trades yet", error: "Didn't load" }[state],
          render: () => (
            <InContext>
              <AgentTrades agent={NIMBUS} state={state} />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Props"
        props={[
          ["WaitingNote reason", "cash, shares, chain, limit, approval, prices, gas, dayEnding."],
          ["LimitNotice resetsAt", "When the plan's limit frees up."],
          ["RouteBreakdown venues", "Each venue and its share of the trade."]
        ]}
        copy={["Say whether money moved: “Nothing was sold.”"]}
      />
    </KitSection>
  )
}

export function RuleChangesSection() {
  return (
    <KitSection
      name="Rule changes"
      purpose="What a change to its rules moves."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "A change",
            render: () => (
              <InContext className="max-w-[640px]">
                <div className="overflow-hidden rounded-lg bg-white shadow-e2">
                  <ChangeRows changes={CHANGES} />
                </div>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="Copy" copy={["A bigger budget is looser, a smaller one tighter."]} />
    </KitSection>
  )
}
