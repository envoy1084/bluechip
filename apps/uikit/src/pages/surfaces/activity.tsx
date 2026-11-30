import { KitPage } from "../../kit/Page.tsx"
import { ActivityScreenSection } from "./activity/ActivityScreen.tsx"
import { ActivitySections } from "./activity/ActivitySections.tsx"

export function ActivityPage() {
  return (
    <KitPage
      title="Activity"
      intro="Every trade, and every dollar in and out: filtered by type and period, the period's totals, the items by day and each one's details. Every example here is made up."
    >
      <ActivityScreenSection />
      <ActivitySections />
    </KitPage>
  )
}
