import { KitPage } from "../../kit/Page.tsx"
import { DecisionLineSection } from "./approvals/DecisionLine.tsx"
import { ApprovalRequestSection, ApprovalsListSection, IntentStatusSection } from "./approvals/Sections.tsx"

export function ApprovalsPage() {
  return (
    <KitPage
      title="Approvals"
      intro="Trades waiting for your Face ID, and how a trade's state is said."
    >
      <ApprovalRequestSection />
      <ApprovalsListSection />
      <IntentStatusSection />
      <DecisionLineSection />
    </KitPage>
  )
}
