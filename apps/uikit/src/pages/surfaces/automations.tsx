import { KitPage } from "../../kit/Page.tsx"
import { HeroSection, ResultsSectionSection, RunsSection } from "./automations/DetailSections.tsx"
import { StepsSection, SummarySection } from "./automations/EditorSections.tsx"
import { ListSection, NoAutomationsSection, OverviewSection, RowSection } from "./automations/ListSections.tsx"

export function AutomationsPage() {
  return (
    <KitPage title="Automations" intro="A trigger, checks and an action, and how its runs went.">
      <OverviewSection />
      <ListSection />
      <RowSection />
      <NoAutomationsSection />
      <HeroSection />
      <ResultsSectionSection />
      <RunsSection />
      <StepsSection />
      <SummarySection />
    </KitPage>
  )
}
