import { KitPage } from "../../kit/Page.tsx"
import {
  ApprovalRequestSection,
  ApprovalsBellSection,
  DecisionLineSection,
  IntentStatusSection,
  TradeApprovalCardSection
} from "./approvals/Sections.tsx"

export function ApprovalsPage() {
  return (
    <KitPage
      title="Approvals"
      intro="Trades waiting for your Face ID, and how a trade's state is said."
    >
      <ApprovalRequestSection />
      <ApprovalsBellSection />
      <IntentStatusSection />
      <DecisionLineSection />
      <TradeApprovalCardSection />
    </KitPage>
  )
}
