import { KitPage } from "../../kit/Page.tsx"
import {
  LockButtonSection,
  LockFactsSection,
  LockOutcomeSection,
  TemplateAutomationsSection,
  WorstCaseSection
} from "./agent-builder/LockSections.tsx"
import { AllocationEditorSection, PolicyFieldsSection, PolicyRowSection } from "./agent-builder/RuleSections.tsx"
import { ScreenSection } from "./agent-builder/ScreenSection.tsx"
import { FlowStepsSection, PresetPickerSection, TemplateCardSection } from "./agent-builder/StartSections.tsx"

export function AgentBuilderPage() {
  return (
    <KitPage
      title="Agent builder"
      intro="Making an agent as the app does it: a starting point, its rules, a review and the lock with Face ID. Every agent, rule and amount here is an example."
    >
      <ScreenSection />
      <FlowStepsSection />
      <TemplateCardSection />
      <PresetPickerSection />
      <PolicyRowSection />
      <PolicyFieldsSection />
      <AllocationEditorSection />
      <WorstCaseSection />
      <LockFactsSection />
      <TemplateAutomationsSection />
      <LockButtonSection />
      <LockOutcomeSection />
    </KitPage>
  )
}
