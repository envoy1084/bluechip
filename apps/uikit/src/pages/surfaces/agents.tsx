import { KitPage } from "../../kit/Page.tsx"
import { AgentCardSection, AgentHeaderSection, AgentStatusSection } from "./agents/AgentSections.tsx"
import { NameSections } from "./agents/NameSections.tsx"
import { PublicSections } from "./agents/PublicSections.tsx"
import {
  AgentTradesSection,
  JournalSection,
  ResultsSection,
  RuleChangesSection,
  TradesInLineSection,
  TradeWithAgentSection,
  UsageSection
} from "./agents/TabSections.tsx"

export function AgentsPage() {
  return (
    <KitPage title="Agents" intro="An agent, what it does, and what it did.">
      <AgentCardSection />
      <AgentStatusSection />
      <AgentHeaderSection />
      <NameSections />
      <PublicSections />
      <TradeWithAgentSection />
      <TradesInLineSection />
      <UsageSection />
      <JournalSection />
      <ResultsSection />
      <AgentTradesSection />
      <RuleChangesSection />
    </KitPage>
  )
}
