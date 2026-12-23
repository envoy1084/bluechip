import { KitPage } from "../../kit/Page.tsx"
import {
  LockOutcomeSection,
  ReviewSection,
  RuleFieldsSection,
  RuleRowSection,
  TargetMixSection,
  TemplateCardSection
} from "./agent-builder/Sections.tsx"

export function AgentBuilderPage() {
  return (
    <KitPage title="Agent builder" intro="Making an agent and locking its rules.">
      <TemplateCardSection />
      <RuleRowSection />
      <RuleFieldsSection />
      <TargetMixSection />
      <ReviewSection />
      <LockOutcomeSection />
    </KitPage>
  )
}
