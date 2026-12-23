// The agents page's sections for what its tabs show: trading with it, today's usage, its history, its results and a
// change of its rules on its way.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ChangeRows, CHANGES } from "./ChangeRows.tsx"
import { FLOOR, HARBOR, KEEL, MONDAY, NIMBUS } from "./examples.ts"
import { JournalTab } from "./JournalTab.tsx"
import { ResultsTab } from "./ResultsTab.tsx"
import { DoneForToday, RebalanceNow, TradeBox, TradeBoxWaiting } from "./TradeWithAgent.tsx"
import { UsageTab } from "./UsageTab.tsx"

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
            label: "Only sells",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBox agent={FLOOR} sides={["sell"]} />
              </InContext>
            )
          },
          {
            label: "Cash loading",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBoxWaiting agent={NIMBUS} failed={false} />
              </InContext>
            )
          },
          {
            label: "Cash didn't load",
            render: () => (
              <InContext className="max-w-[460px]">
                <TradeBoxWaiting agent={NIMBUS} failed />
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
          "Buy and Sell show only when its rules let it do both.",
          "An amount it can't ask for says why under the field, as the stock's trade box does."
        ]}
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
          ...([
            ["Nearly used", NIMBUS, "loaded", 210],
            ["Used up", MONDAY, "used", undefined],
            ["Loading", NIMBUS, "loading", undefined],
            ["Didn't load", NIMBUS, "error", undefined],
            ["Session ended", NIMBUS, "ended", undefined],
            ["Not locked", HARBOR, "unlocked", undefined]
          ] as const).map(([label, agent, state, spent]) => ({
            label,
            render: () => (
              <InContext>
                <UsageTab agent={agent} state={state} {...(spent === undefined ? {} : { spent, trades: 9 })} />
              </InContext>
            )
          }))
        ]}
      />
      <UsageNote
        when="Props"
        props={[
          ["variant", "bar (list cards, limit cards), ring, or dial (the hero)."],
          ["dayGone", "How much of the day has gone, 0 to 1."],
          ["compact", "The bar alone, beside its own words."]
        ]}
        copy={[
          "Blue while there's room, amber from 80%, red when used up.",
          "Its reads come from Base, so a read that fails says so and nothing else."
        ]}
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
        states={[
          ...(["loaded", "loading", "empty", "error"] as const).map((state) => ({
            label: { loaded: "Written", loading: "Loading", empty: "Nothing yet", error: "Didn't load" }[state],
            render: () => (
              <InContext>
                <JournalTab agent={NIMBUS} state={state} />
              </InContext>
            )
          })),
          {
            label: "Only trades",
            render: () => (
              <InContext>
                <JournalTab agent={NIMBUS} state="loaded" only="trades" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[
          ["WaitingNote reason", "cash, shares, chain, limit, approval, sponsoredGas, prices, gas, dayEnding."],
          ["LimitNotice resetsAt", "When the plan's limit frees up."]
        ]}
        copy={[
          "A trade is the activity page's row: a sent one opens its details, one not sent says why.",
          "A filter with nothing under it says where its lines would show."
        ]}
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
            label: "Loading",
            render: () => (
              <InContext>
                <ResultsTab agent={NIMBUS} state="loading" />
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
              <InContext className="grid max-w-[640px] gap-3">
                <SectionHeader
                  id="rules-change-example"
                  level="h3"
                  title="The change on its way"
                  description="Its new rules take force once Base has them."
                />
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
