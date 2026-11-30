import { AppPage } from "../../../components/layout/AppPage.tsx"
import { BackToSettings } from "../../../components/layout/BackToSettings.tsx"
import { DevicesCard } from "../components/DevicesCard.tsx"
import { PasskeysCard } from "../components/PasskeysCard.tsx"
import { RecoveryCard } from "../components/RecoveryCard.tsx"
import { SecurityLogCard } from "../components/SecurityLogCard.tsx"

/**
 * Who can sign for the account and get back into it: its passkeys, the recovery key, the devices signed in, and the
 * log of every sign-in and change to them.
 */
export function SecurityScreen() {
  return (
    <AppPage title="Security" actions={<BackToSettings />}>
      <PasskeysCard />
      <RecoveryCard />
      <DevicesCard />
      <SecurityLogCard />
    </AppPage>
  )
}
