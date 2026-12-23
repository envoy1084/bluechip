import { KitPage } from "../../kit/Page.tsx"
import { AgentListSection } from "./agents/AgentList.tsx"
import { AgentCardSection, AgentHeaderSection, AgentStatusSection } from "./agents/AgentSections.tsx"
import { Erc8004Sections } from "./agents/Erc8004Sections.tsx"
import { NameSections } from "./agents/NameSections.tsx"
import { PublicSections } from "./agents/PublicSections.tsx"
import {
  JournalSection,
  ResultsSection,
  RuleChangesSection,
  TradeWithAgentSection,
  UsageSection
} from "./agents/TabSections.tsx"

export function AgentsPage() {
  return (
    <KitPage title="Agents" intro="An agent, what it does, and what it did.">
      <AgentListSection />
      <AgentCardSection />
      <AgentStatusSection />
      <AgentHeaderSection />
      <NameSections />
      <PublicSections />
      <Erc8004Sections />
      <TradeWithAgentSection />
      <UsageSection />
      <JournalSection />
      <ResultsSection />
      <RuleChangesSection />
    </KitPage>
  )
}
