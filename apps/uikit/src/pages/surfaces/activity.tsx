import { Toaster } from "@bluechip/ui/components/toast"
import { KitPage } from "../../kit/Page.tsx"
import { ActivitySections } from "./activity/ActivitySections.tsx"

export function ActivityPage() {
  return (
    <KitPage title="Activity" intro="Every trade, and every dollar in and out.">
      <ActivitySections />
      <Toaster />
    </KitPage>
  )
}
