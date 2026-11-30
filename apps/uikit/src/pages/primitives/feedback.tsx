import { KitPage } from "../../kit/Page.tsx"
import { EmptySection, ProgressSection, SkeletonSection, SpinnerSection } from "./feedback/loading.tsx"
import { AlertSection, BadgeSection, KbdSection } from "./feedback/messages.tsx"

export function FeedbackPage() {
  return (
    <KitPage
      title="Feedback"
      intro="Alerts, loading and empty views."
    >
      <AlertSection />
      <SkeletonSection />
      <SpinnerSection />
      <EmptySection />
      <BadgeSection />
      <ProgressSection />
      <KbdSection />
    </KitPage>
  )
}
