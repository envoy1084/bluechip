// The automations page's sections for one automation: its hero, its results and its runs.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AUTOMATIONS, DIP, MONDAY, STANDING, STANDINGS } from "./examples.ts"
import { AutomationHero, ResultsSection } from "./Hero.tsx"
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
        states={STANDINGS.map((standing) => ({
          label: STANDING[standing].label,
          render: () => (
            <InContext>
              <AutomationHero automation={standing === "active" ? MONDAY : DIP} standing={standing} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="Copy" copy={["Edit opens the editor in a sheet, so its runs stay put."]} />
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
      <InContext>
        <ResultsSection />
      </InContext>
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
