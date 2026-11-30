import { KitPage } from "../../kit/Page.tsx"
import { EmptySection, ProgressSection, SkeletonSection, SpinnerSection } from "./feedback/loading.tsx"
import { AlertSection, BadgeSection, KbdSection } from "./feedback/messages.tsx"

export function FeedbackPage() {
  return (
    <KitPage
      title="Feedback"
      intro="How the app says what's going on: alerts that stay until they're resolved, the shape of what's loading, and empty views that say what comes next."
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
