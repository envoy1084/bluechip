import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { EligibilityChoice, PasskeySignIn, RecoverStepCard } from "./sign-in/Parts.tsx"

export function SignInPage() {
  return (
    <KitPage title="Sign-in and recovery" intro="Signing in, eligibility, and getting back in.">
      <KitSection
        name="Passkey sign-in"
        purpose="The one way to sign in."
        source="@bluechip/ui/components/button"
        usedIn={["auth", "recover"]}
      >
        <InContext frame="phone">
          <StateSwitch
            states={[
              { label: "Signs in", render: () => <PasskeySignIn /> },
              { label: "Cancelled", render: () => <PasskeySignIn outcome="cancelled" /> },
              { label: "Failed", render: () => <PasskeySignIn outcome="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Welcome and after recovery"
          props={[["variant", "secondary under Create account; primary when it's the only way."]]}
          copy={["A cancelled Face ID is a quiet note, not an error."]}
        />
      </KitSection>

      <KitSection
        name="Eligibility choice"
        purpose="Where you live, asked once before you add cash."
        source="@bluechip/ui/components/radio-group"
        usedIn={["auth"]}
      >
        <InContext frame="phone">
          <StateSwitch
            states={[
              { label: "Outside the US", render: () => <EligibilityChoice /> },
              { label: "In the US", render: () => <EligibilityChoice initial="us" /> }
            ]}
          />
        </InContext>
        <UsageNote when="After the account is made" copy={["No way on, but a way out: offer Sign out."]} />
      </KitSection>

      <KitSection
        name="Recovery steps"
        purpose="Back in with a recovery key, 48 hours after it asks."
        source="@bluechip/ui/bluechip/outcome"
        usedIn={["recover"]}
      >
        <InContext frame="phone">
          <StateSwitch
            states={[
              { label: "Ask", render: () => <RecoverStepCard step="ask" /> },
              { label: "Waiting", render: () => <RecoverStepCard step="waiting" /> },
              { label: "Ready", render: () => <RecoverStepCard step="ready" /> }
            ]}
          />
        </InContext>
        <UsageNote when="On the recovery page" copy={["Say when it can go through, and that the owner can cancel."]} />
      </KitSection>
    </KitPage>
  )
}
