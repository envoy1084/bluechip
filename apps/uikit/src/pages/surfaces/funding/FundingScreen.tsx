// Sign-up's last step as the web app lays it out (`features/funding/screens/DepositScreen.tsx`): Add cash, then home.
import { KitSection } from "../../../kit/Page.tsx"
import { ScreenSwitch } from "../money/ScreenSwitch.tsx"
import { DepositStep } from "./AddCash.tsx"

export function FundingScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Sign-up's last step: the account's address and QR code to send USDC on Base to, the moment cash arrives, then one way on to home whether or not cash came yet. The same panel is the Add cash dialog on every signed-in page."
      source="apps/web features/funding/screens/DepositScreen.tsx"
      usedIn={["funding", "auth"]}
    >
      <ScreenSwitch
        states={[
          { label: "Waiting for cash", render: (phone) => <DepositStep phone={phone} /> },
          { label: "Cash arrived", render: (phone) => <DepositStep phone={phone} arrived /> }
        ]}
      />
    </KitSection>
  )
}
