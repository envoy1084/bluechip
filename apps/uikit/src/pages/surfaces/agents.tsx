import { KitPage } from "../../kit/Page.tsx"
import {
  AgentAlertsSection,
  AgentAvatarSection,
  AgentHeaderSection,
  AgentListCardSection,
  AgentListToolbarSection,
  AgentStatusSection,
  AgentTabsSection,
  RemoveConfirmSection
} from "./agents/IdentitySections.tsx"
import { ScreenSection } from "./agents/ScreenSection.tsx"
import {
  AgentTradesSection,
  ChangeRowsSection,
  JournalSection,
  LimitCardSection,
  ResultsSection,
  SessionHistorySection,
  TradeWithAgentSection,
  UsageSection
} from "./agents/TabSections.tsx"

export function AgentsPage() {
  return (
    <KitPage
      title="Agents"
      intro="Your agents as the app shows them: the list, an agent's page with its overview, automations, journal, results, usage and history, and changing its rules. Every agent, amount and trade here is an example."
    >
      <ScreenSection />
      <AgentStatusSection />
      <AgentAvatarSection />
      <AgentListCardSection />
      <AgentListToolbarSection />
      <AgentHeaderSection />
      <AgentAlertsSection />
      <RemoveConfirmSection />
      <AgentTabsSection />
      <TradeWithAgentSection />
      <UsageSection />
      <LimitCardSection />
      <JournalSection />
      <ResultsSection />
      <AgentTradesSection />
      <SessionHistorySection />
      <ChangeRowsSection />
    </KitPage>
  )
}
