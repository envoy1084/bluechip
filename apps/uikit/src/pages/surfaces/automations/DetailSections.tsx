// The automations page's sections for one automation: its hero and settings, its results, its runs and a judgment.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AutomationHero, ResultsSection } from "./DetailScreen.tsx"
import { AUTOMATIONS, DIP, MONDAY, STANDING, STANDINGS } from "./examples.ts"
import { SettingsChips } from "./parts.tsx"
import { JudgmentCard, RunTimeline } from "./RunTimeline.tsx"

export function HeroSection() {
  return (
    <KitSection
      name="Automation hero"
      purpose="The top of an automation's page: its trigger in halftone, where it stands, what it does in a sentence, who trades, why it needs a look, Pause or Resume, Edit and Delete; then how often and when it ran, and its settings as chips."
      source="@bluechip/ui/bluechip/stat-tile + status-pill"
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
      <UsageNote when="An automation's page. Edit opens the editor in a sheet over the page, so its runs stay where they were." />
    </KitSection>
  )
}

export function SettingsChipsSection() {
  return (
    <KitSection
      name="Settings chips"
      purpose="An automation's settings as chips, each with its icon: the wait between runs, how often and until when, quiet and market hours."
      source="@bluechip/ui/icons/icon"
      usedIn={["automations"]}
    >
      <InContext>
        <SettingsChips />
      </InContext>
      <UsageNote when="Under the hero's facts, and in the editor's sentence. A setting at no limit has no chip." />
    </KitSection>
  )
}

export function ResultsSectionSection() {
  return (
    <KitSection
      name="Automation results"
      purpose="What its runs came to, from the ledger: how they ended as one split bar with a count each, the money moved, and what its sales locked in."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations"]}
    >
      <InContext>
        <ResultsSection />
      </InContext>
      <UsageNote when="Between the hero and the runs, once it has run." />
    </KitSection>
  )
}

export function RunsSection() {
  return (
    <KitSection
      name="Run timeline"
      purpose="Its runs, newest first by day, under what comes next: each with what fired it, each check it made (held or not, with a model's answer where one decided it), why it ended so, and the trades it proposed."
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
      <UsageNote when="The bottom of an automation's page. Each trade it proposed is drawn as the intents feature draws one, with Review where it waits for you." />
    </KitSection>
  )
}

export function JudgmentSection() {
  return (
    <KitSection
      name="Judgment card"
      purpose="A model's answer to one check: the question, yes or no, how sure on a bar against how sure it had to be, its reason, and the story it read."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["automations", "agents"]}
    >
      <InContext className="max-w-[520px]">
        <JudgmentCard />
      </InContext>
      <UsageNote when="Inside a run's Judgment check." copy={["“Yes, 82% sure”; “It needed 70% sure to count.”"]} />
    </KitSection>
  )
}
