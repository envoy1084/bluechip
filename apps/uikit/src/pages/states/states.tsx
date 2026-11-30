import { KitPage } from "../../kit/Page.tsx"
import { NothingYetSection } from "./states/empty.tsx"
import { AgentTradeSection, OutcomeSection } from "./states/outcomes.tsx"
import { AutomationRunSection, MarketClosedSection } from "./states/waits.tsx"

export function StatesPage() {
  return (
    <KitPage
      title="States"
      intro="How things end, and what the app says while nothing can happen yet: a trade filled or stopped by a limit, a wait with when it tries again, a closed market, a skipped run, an empty list. One place says what happened and what to do next."
    >
      <OutcomeSection />
      <AgentTradeSection />
      <MarketClosedSection />
      <AutomationRunSection />
      <NothingYetSection />
    </KitPage>
  )
}
