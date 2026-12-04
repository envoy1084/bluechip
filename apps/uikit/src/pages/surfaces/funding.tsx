import { Toaster } from "@bluechip/ui/components/toast"
import { KitPage } from "../../kit/Page.tsx"
import { FundingSections } from "./funding/FundingSections.tsx"
import { RecipientSection } from "./funding/RecipientSection.tsx"

export function FundingPage() {
  return (
    <KitPage title="Funding" intro="Cash in and out of your account.">
      <FundingSections />
      <RecipientSection />
      <Toaster />
    </KitPage>
  )
}
