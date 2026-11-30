// The agents page's sections for what its tabs show: trading with it, today's usage and each limit, the journal, its
// results, its trades, its rules over time, and a change of its rules.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ChangeRows, CHANGES } from "./ChangeRows.tsx"
import { KEEL, LIMITS, MONDAY, NIMBUS } from "./examples.ts"
import { AgentTrades, SessionHistory } from "./HistoryTab.tsx"
import { JournalTab } from "./JournalTab.tsx"
import { DoneForToday, RebalanceNow, TradeBox } from "./OverviewTab.tsx"
import { ResultsTab } from "./ResultsTab.tsx"
import { LimitCard, UsageTab } from "./UsageTab.tsx"

export function TradeWithAgentSection() {
  return (
    <KitSection
      name="Trade with this agent"
      purpose="Asking the agent for one trade: a stock it may trade, buy or sell, how much, what it gets at today's price, and what its policies would do, said as you type. A rebalancer offers a rebalance; an agent done for today says until when."
      source="@bluechip/ui/bluechip/order-preview + ticker-chip"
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
        when="Beside an agent's rules on its Overview tab while it can trade. Its rules decide before anything is sent: over its largest trade it asks for your Face ID."
        copy={["The button names the agent: “Ask Nimbus to buy”."]}
      />
    </KitSection>
  )
}

export function UsageSection() {
  return (
    <KitSection
      name="Today's usage"
      purpose="What a locked agent has used, read from its session on Base: room left today in a headline and a sentence, the countdown to midnight UTC, then each limit."
      source="@bluechip/ui/bluechip/status-pill + illustrations"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Room left",
            render: () => (
              <InContext>
                <UsageTab agent={NIMBUS} state="loaded" />
              </InContext>
            )
          },
          {
            label: "Used up",
            render: () => (
              <InContext>
                <UsageTab agent={MONDAY} state="used" />
              </InContext>
            )
          },
          {
            label: "Loading",
            render: () => (
              <InContext>
                <UsageTab agent={NIMBUS} state="loading" />
              </InContext>
            )
          },
          {
            label: "Didn't read",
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
        when="An agent's Usage tab. The app puts the daily budget on a dial against the day (usage-dial) beside the headline; the kit leaves it out."
        copy={[
          "“$110 left to spend today”, then what it has done: “has spent $140 of its $250 budget and made 4 of its 12 trades”."
        ]}
      />
    </KitSection>
  )
}

export function LimitCardSection() {
  return (
    <KitSection
      name="Limit card"
      purpose="One limit as a card: what it counts, how much is used, how it stands, and what's left or how it counts, pinned to the bottom so a row of cards lines up."
      source="@bluechip/ui/motion/number-roll + status-pill"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={LIMITS.map((limit) => ({
          label: limit.title,
          render: () => (
            <InContext className="max-w-[360px]">
              <LimitCard limit={limit} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="Under the usage hero, three across. The app draws a bar with a tick where the day stands (usage-meter) between the number and the footer; the kit leaves it out." />
    </KitSection>
  )
}

export function JournalSection() {
  return (
    <KitSection
      name="Journal"
      purpose="What the agent did and why, in bluechip's words, newest first by day: its trades with what its rules decided, its automations' runs with their judgments, and each change to its rules. Filtered by kind."
      source="@bluechip/ui/bluechip/status-pill + ticker-chip"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={(["loaded", "loading", "empty", "error"] as const).map((state) => ({
          label: { loaded: "Written", loading: "Loading", empty: "Nothing yet", error: "Didn't load" }[state],
          render: () => (
            <InContext>
              <JournalTab agent={NIMBUS} state={state} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="An agent's Journal tab. A trade waiting for you is tinted blue, a block red; the reason sits under a quiet “Why”." />
    </KitSection>
  )
}

export function ResultsSection() {
  return (
    <KitSection
      name="Agent results"
      purpose="What the agent contributed, from the ledger: its profit over time and in all, what it moved and what that cost, how its policies decided, and a rebalancer's drift from its mix."
      source="@bluechip/ui/bluechip/portfolio-chart + components/chart"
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
      <UsageNote when="An agent's Results tab. Profit is signed and colored: gains green, losses red, nothing grey." />
    </KitSection>
  )
}

export function AgentTradesSection() {
  return (
    <KitSection
      name="Agent trades"
      purpose="Every trade the agent was asked for, by day: who asked and why, what its policies decided, what it filled at, the trades planned with it, and Cancel or Review where it waits."
      source="@bluechip/ui/bluechip/trade-receipt + status-pill"
      usedIn={["agents", "intents"]}
    >
      <StateSwitch
        states={(["loaded", "loading", "empty", "error"] as const).map((state) => ({
          label: { loaded: "Trades", loading: "Loading", empty: "No trades yet", error: "Didn't load" }[state],
          render: () => (
            <InContext>
              <AgentTrades agent={NIMBUS} state={state} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="An agent's History tab, above its rules over time. A trade waiting for you shows no pill: its Review button says it." />
    </KitSection>
  )
}

export function SessionHistorySection() {
  return (
    <KitSection
      name="Rules over time"
      purpose="Every set of rules locked for the agent, newest first, on a timeline: when and by whom, whether it's in force, its stocks and limits, and what it changed from the one before."
      source="@bluechip/ui/components/collapsible + status-pill"
      usedIn={["agents"]}
    >
      <InContext>
        <SessionHistory />
      </InContext>
      <UsageNote when="An agent's History tab. The one in force has a green dot; one on its way, blue; the rest grey." />
    </KitSection>
  )
}

export function ChangeRowsSection() {
  return (
    <KitSection
      name="Rule change"
      purpose="A change of an agent's rules, policy by policy: each value that moves, struck through then the new one, and whether it got tighter, looser, new or removed."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["agents"]}
    >
      <InContext className="max-w-[640px]">
        <div className="overflow-hidden rounded-lg bg-white shadow-e2">
          <ChangeRows changes={CHANGES} />
        </div>
      </InContext>
      <UsageNote
        when="Reviewing an edit, a change on its way to Base, and What changed in its history. Safer is positive; looser is worth a look."
        copy={["A bigger daily budget is looser, a smaller one tighter: it's a row of its own."]}
      />
    </KitSection>
  )
}
