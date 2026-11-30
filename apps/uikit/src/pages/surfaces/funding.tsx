import { KitPage } from "../../kit/Page.tsx"
import { FundingScreenSection } from "./funding/FundingScreen.tsx"
import { FundingSections } from "./funding/FundingSections.tsx"

export function FundingPage() {
  return (
    <KitPage
      title="Funding"
      intro="Cash in and out: the address and QR code to send USDC on Base to, the moment it lands, and a withdrawal to any address, reviewed and approved with Face ID. Every example here is made up."
    >
      <FundingScreenSection />
      <FundingSections />
    </KitPage>
  )
}
