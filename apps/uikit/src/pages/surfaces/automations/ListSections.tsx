// The automations page's sections for the list: how they stand, the list with its toolbar, one row, and none yet.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AutomationsList } from "./AutomationsList.tsx"
import { AUTOMATIONS, ORPHANED, STANDING, UNAVAILABLE } from "./examples.ts"
import { AutomationRow, AutomationsOverview, type Glance } from "./ListRows.tsx"
import { AskAssistantButton, NewAutomationButton, NoAutomations } from "./NoAutomations.tsx"

const GLANCES: ReadonlyArray<{ readonly label: string; readonly glance: Glance }> = [
  { label: "One needs attention", glance: { active: 4, paused: 1, needLook: ["Buy the dip"], today: 3 } },
  {
    label: "Two need attention",
    glance: { active: 4, paused: 1, needLook: ["Buy the dip", "Weekly Apple"], today: 3 }
  },
  { label: "Ran today", glance: { active: 4, paused: 1, needLook: [], today: 3 } },
  { label: "Ran once", glance: { active: 4, paused: 1, needLook: [], today: 1 } },
  { label: "Nothing run yet", glance: { active: 4, paused: 1, needLook: [], today: 0 } },
  { label: "Nothing running", glance: { active: 0, paused: 2, needLook: [], today: 0 } }
]

export function OverviewSection() {
  return (
    <KitSection
      name="Automations overview"
      purpose="How they stand at a glance."
      source="@bluechip/ui/motion/number-roll"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={GLANCES.map(({ label, glance }) => ({
          label,
          render: () => (
            <InContext>
              <AutomationsOverview glance={glance} />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Copy"
        copy={[
          "“4 automations watching for you”, then which need a look, by name.",
          "With none needing a look, how often they ran today."
        ]}
      />
    </KitSection>
  )
}

const LISTED = [...AUTOMATIONS, ORPHANED]

export function ListSection() {
  return (
    <KitSection
      name="Automations list"
      purpose="Whose to show and in which state, then the rows, those needing a look first."
      source="@bluechip/ui/bluechip/filter-tabs"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Automations",
            render: () => (
              <InContext frame="page">
                <AutomationsList automations={LISTED} />
              </InContext>
            )
          },
          {
            label: "Nothing paused",
            render: () => (
              <InContext frame="page">
                <AutomationsList
                  automations={LISTED.filter((automation) => automation.standing !== "paused")}
                  initialFilter="paused"
                />
              </InContext>
            )
          },
          {
            label: "Loading",
            render: () => (
              <InContext frame="page">
                <div aria-busy className="grid gap-4">
                  <SkeletonBlock className="h-[184px] w-full rounded-lg" />
                  <SkeletonBlock className="h-[260px] w-full rounded-lg" />
                </div>
              </InContext>
            )
          },
          {
            label: "Couldn't load",
            render: () => (
              <InContext frame="page">
                <LoadProblem what="your automations" onRetry={() => {}} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="When"
        copy={[
          "The toolbar shows from four automations; fewer read at a glance.",
          "Picking one agent hides who trades on each row."
        ]}
      />
    </KitSection>
  )
}

export function RowSection() {
  return (
    <KitSection
      name="Automation row"
      purpose="One automation, its latest runs, and Pause."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={[
          ...AUTOMATIONS.map((automation) => ({
            label: STANDING[automation.standing].label === "Active" ?
              automation.name :
              STANDING[automation.standing].label,
            render: () => (
              <InContext>
                <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
                  <AutomationRow automation={automation} showTrader />
                </ul>
              </InContext>
            )
          })),
          {
            label: "A removed agent",
            render: () => (
              <InContext>
                <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
                  <AutomationRow automation={ORPHANED} showTrader />
                </ul>
              </InContext>
            )
          },
          {
            label: "Pause fails",
            render: () => (
              <InContext>
                <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
                  <AutomationRow automation={AUTOMATIONS[1]!} showTrader pauseFails />
                </ul>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[["showTrader", "Off on an agent's page, and when the list shows one agent's."]]}
        copy={["One sentence says what it does, stocks behind their chips, amounts in bold."]}
      />
    </KitSection>
  )
}

export function NoAutomationsSection() {
  return (
    <KitSection
      name="No automations"
      purpose="None yet: what can start one."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations", "agents"]}
    >
      <InContext>
        <NoAutomations
          unavailable={UNAVAILABLE}
          actions={
            <>
              <NewAutomationButton size="md" />
              <AskAssistantButton />
            </>
          }
        >
          Trade on a schedule, a price move or the news, always inside your agent's rules or with your Face ID.
        </NoAutomations>
      </InContext>
      <UsageNote
        when="When"
        copy={["A trigger none of your agents (or you) can run is dimmed, its reason on hover."]}
      />
    </KitSection>
  )
}
