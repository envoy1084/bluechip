import { KitPage } from "../../kit/Page.tsx"
import {
  ApprovalRequestSection,
  ApprovalsBellSection,
  DecisionLineSection,
  IntentLineSection,
  IntentStatusSection,
  ScreenSection,
  TradeApprovalCardSection
} from "./approvals/Sections.tsx"

export function ApprovalsPage() {
  return (
    <KitPage
      title="Approvals"
      intro="Trades waiting for your Face ID as the app shows them: an agent's over its limit, and your own from chat, with the words every trade's status is said in. Every trade and time here is an example."
    >
      <ScreenSection />
      <ApprovalRequestSection />
      <ApprovalsBellSection />
      <IntentStatusSection />
      <DecisionLineSection />
      <IntentLineSection />
      <TradeApprovalCardSection />
    </KitPage>
  )
}
