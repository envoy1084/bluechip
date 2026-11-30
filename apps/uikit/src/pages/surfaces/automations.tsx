import { KitPage } from "../../kit/Page.tsx"
import {
  HeroSection,
  JudgmentSection,
  ResultsSectionSection,
  RunsSection,
  SettingsChipsSection
} from "./automations/DetailSections.tsx"
import {
  EditSheetSection,
  SaveBarSection,
  StarterSection,
  StepsSection,
  SummarySection
} from "./automations/EditorSections.tsx"
import {
  NoAutomationsSection,
  OverviewSection,
  RowSection,
  RunStripSection,
  TraderSelectSection,
  TriggerArtSection
} from "./automations/ListSections.tsx"
import { ScreenSection } from "./automations/ScreenSection.tsx"

export function AutomationsPage() {
  return (
    <KitPage
      title="Automations"
      intro="Automations as the app shows them: the list of yours and your agents', one automation with its runs, and the editor that makes one. Every automation, run and amount here is an example."
    >
      <ScreenSection />
      <OverviewSection />
      <RowSection />
      <TraderSelectSection />
      <TriggerArtSection />
      <RunStripSection />
      <NoAutomationsSection />
      <HeroSection />
      <SettingsChipsSection />
      <ResultsSectionSection />
      <RunsSection />
      <JudgmentSection />
      <StarterSection />
      <StepsSection />
      <SummarySection />
      <SaveBarSection />
      <EditSheetSection />
    </KitPage>
  )
}
