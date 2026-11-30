import { KitPage } from "../../kit/Page.tsx"
import {
  LockOutcomeSection,
  PolicyFieldsSection,
  PolicyRowSection,
  ReviewSection,
  TargetMixSection,
  TemplateCardSection
} from "./agent-builder/Sections.tsx"

export function AgentBuilderPage() {
  return (
    <KitPage title="Agent builder" intro="Making an agent and locking its rules.">
      <TemplateCardSection />
      <PolicyRowSection />
      <PolicyFieldsSection />
      <TargetMixSection />
      <ReviewSection />
      <LockOutcomeSection />
    </KitPage>
  )
}
