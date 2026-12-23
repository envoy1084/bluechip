// The automations page's sections for one automation: its hero, its results and its runs.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AUTOMATIONS, DIP, MONDAY, ORPHANED, STANDING, STANDINGS } from "./examples.ts"
import { AutomationHero } from "./Hero.tsx"
import { ResultsSection } from "./Results.tsx"
import { RunTimeline } from "./RunTimeline.tsx"

export function HeroSection() {
  return (
    <KitSection
      name="Automation hero"
      purpose="What it does, who trades, and its controls."
      source="@bluechip/ui/bluechip/stat-tile"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={[
          ...STANDINGS.map((standing) => ({
            label: STANDING[standing].label,
            render: () => (
              <InContext>
                <AutomationHero automation={standing === "active" ? MONDAY : DIP} standing={standing} />
              </InContext>
            )
          })),
          {
            label: "Its agent is gone",
            render: () => (
              <InContext>
                <AutomationHero automation={ORPHANED} standing="active" />
              </InContext>
            )
          },
          {
            label: "A change fails",
            render: () => (
              <InContext>
                <AutomationHero automation={MONDAY} standing="active" changeFails />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "Edit opens the editor in a sheet, so its runs stay put.",
          "Delete asks first: “It stops at once and won't run again.”"
        ]}
      />
    </KitSection>
  )
}

export function ResultsSectionSection() {
  return (
    <KitSection
      name="Automation results"
      purpose="What its runs came to."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Results",
            render: () => (
              <InContext>
                <ResultsSection />
              </InContext>
            )
          },
          {
            label: "Loading",
            render: () => (
              <InContext>
                <ResultsSection loading />
              </InContext>
            )
          }
        ]}
      />
    </KitSection>
  )
}

export function RunsSection() {
  return (
    <KitSection
      name="Run timeline"
      purpose="Each run: what fired it, what it checked, how it ended."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Runs",
            render: () => (
              <InContext>
                <RunTimeline automation={DIP} standing="failing" />
              </InContext>
            )
          },
          {
            label: "Paused",
            render: () => (
              <InContext>
                <RunTimeline automation={DIP} standing="paused" />
              </InContext>
            )
          },
          {
            label: "Skipped by the plan",
            render: () => (
              <InContext>
                <RunTimeline automation={DIP} standing="active" skip="limited" />
              </InContext>
            )
          },
          {
            label: "Skipped by a switch",
            render: () => (
              <InContext>
                <RunTimeline automation={DIP} standing="active" skip="switched" />
              </InContext>
            )
          },
          {
            label: "No runs yet",
            render: () => (
              <InContext>
                <RunTimeline automation={DIP} standing="active" empty />
              </InContext>
            )
          },
          {
            label: "Ended without running",
            render: () => (
              <InContext>
                <RunTimeline automation={AUTOMATIONS[5]!} standing="expired" />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="Copy" copy={["A model's answer says how sure: “Yes, 82% sure”."]} />
    </KitSection>
  )
}
