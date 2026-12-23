import { KitPage } from "../../kit/Page.tsx"
import { NothingYetSection } from "./states/empty.tsx"
import { AgentTradeSection, OutcomeSection } from "./states/outcomes.tsx"
import { AutomationRunSection, MarketClosedSection, WaitingNoteSection } from "./states/waits.tsx"

export function StatesPage() {
  return (
    <KitPage
      title="States"
      intro="How things end, and what the app says while waiting."
    >
      <OutcomeSection />
      <AgentTradeSection />
      <WaitingNoteSection />
      <MarketClosedSection />
      <AutomationRunSection />
      <NothingYetSection />
    </KitPage>
  )
}
