// The automations page's sections for the list: its overview, a row, whose to show, a trigger's art, the run strip
// and the empty state.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { NIMBUS } from "../agents/examples.ts"
import { AgentAutomations } from "./AgentAutomations.tsx"
import { AUTOMATIONS, CHIPS, DIP, MONDAY, STANDING } from "./examples.ts"
import { AutomationRow, AutomationsOverview } from "./ListRows.tsx"
import { NoAutomations, TraderSelect } from "./ListScreen.tsx"
import { RunStrip, TriggerArt } from "./parts.tsx"

export function OverviewSection() {
  return (
    <KitSection
      name="Automations overview"
      purpose="How your automations stand at a glance: how many are running in a headline, which need a look, then the counts of active, paused, needing attention and today's runs."
      source="@bluechip/ui/motion/number-roll + illustrations"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Needs attention",
            render: () => (
              <InContext>
                <AutomationsOverview />
              </InContext>
            )
          },
          {
            label: "All well",
            render: () => (
              <InContext>
                <AutomationsOverview attention={false} />
              </InContext>
            )
          },
          {
            label: "On an agent's page",
            render: () => (
              <InContext>
                <AutomationsOverview compact />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Above the list; compact, without the illustration, on an agent's Automations tab."
        copy={["“4 automations watching for you”, “Buy the dip needs attention.”"]}
      />
    </KitSection>
  )
}

export function RowSection() {
  return (
    <KitSection
      name="Automation row"
      purpose="One automation in a list: its trigger's picture, its name and standing, what it does in a sentence, what it's doing now and how it last ran, why it needs a look, its latest runs as marks, and Pause or Resume."
      source="@bluechip/ui/bluechip/status-pill + ticker-chip"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={AUTOMATIONS.map((automation) => ({
          label: STANDING[automation.standing].label === "Active"
            ? automation.name
            : STANDING[automation.standing].label,
          render: () => (
            <InContext>
              <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
                <AutomationRow automation={automation} showTrader />
              </ul>
            </InContext>
          )
        }))}
      />
      <UsageNote when="In the automations list, and an agent's Automations tab (without who trades, since it's the agent's own)." />
    </KitSection>
  )
}

export function TraderSelectSection() {
  return (
    <KitSection
      name="Trades through"
      purpose="Whose automations the list shows: all agents', your own (with Face ID), or one agent's, each with its avatar and how many it has."
      source="@bluechip/ui/components/select"
      usedIn={["automations"]}
    >
      <InContext>
        <TraderSelect />
      </InContext>
      <UsageNote when="Beside the filter, once there are four automations or more. Only those that have an automation are offered." />
    </KitSection>
  )
}

export function TriggerArtSection() {
  return (
    <KitSection
      name="Trigger art"
      purpose="What starts an automation, as its illustration on a tile: pixel art for lists, a drifting halftone for its page; greyed when it's paused or over."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations", "agents"]}
    >
      <InContext className="flex flex-wrap items-center gap-4">
        {(["schedule", "priceMove", "priceCross", "drift", "portfolio", "news"] as const).map((type) => (
          <TriggerArt key={type} type={type} />
        ))}
        <TriggerArt type="priceMove" dimmed />
        <TriggerArt type="news" size="hero" />
      </InContext>
      <UsageNote when="Leading a row, and at the top of an automation's page. Decorative: the sentence beside it says the trigger." />
    </KitSection>
  )
}

export function RunStripSection() {
  return (
    <KitSection
      name="Run strip"
      purpose="The latest runs as a row of marks, oldest on the left and the newest tallest: green traded, red blocked, blue asked you, amber failed, grey nothing traded."
      source="@bluechip/ui/lib/cn"
      usedIn={["automations"]}
    >
      <InContext className="flex flex-wrap items-center gap-8">
        <RunStrip runs={MONDAY.runs} />
        <RunStrip runs={DIP.runs} />
        <RunStrip runs={CHIPS.runs} />
      </InContext>
      <UsageNote when="On an automation's row, above Pause; said in words to screen readers." />
    </KitSection>
  )
}

export function NoAutomationsSection() {
  return (
    <KitSection
      name="No automations"
      purpose="No automations yet: what they do, every trigger they can start from with its first example (each opens a new one on that trigger), and the ways to make one."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Your list",
            render: () => (
              <InContext>
                <NoAutomations>
                  Trade on a schedule, a price move or the news, always inside your agent's rules or with your Face ID.
                </NoAutomations>
              </InContext>
            )
          },
          {
            label: "An agent's tab",
            render: () => (
              <InContext>
                <AgentAutomations agent={{ ...NIMBUS, id: "agt_new", name: "Harbor" }} open />
              </InContext>
            )
          },
          {
            label: "Agent not running",
            render: () => (
              <InContext>
                <AgentAutomations agent={{ ...NIMBUS, name: "Ridge" }} open={false} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="The automations page and an agent's Automations tab before there are any. A trigger the agent can't run says why instead." />
    </KitSection>
  )
}
