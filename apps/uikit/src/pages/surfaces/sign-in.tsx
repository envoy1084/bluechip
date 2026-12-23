import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { CreateAccount, EligibilityChoice, PasskeySignIn } from "./sign-in/Parts.tsx"
import { RecoverSteps } from "./sign-in/Recover.tsx"

export function SignInPage() {
  return (
    <KitPage title="Sign-in and recovery" intro="Creating an account, signing in, eligibility, and getting back in.">
      <KitSection
        name="Create account"
        purpose="The welcome page's two ways in: a new passkey, or the one you have."
        source="@bluechip/ui/motion/seal"
        usedIn={["auth"]}
      >
        <InContext frame="phone">
          <StateSwitch
            states={[
              { label: "Created", render: () => <CreateAccount outcome="created" /> },
              { label: "Cancelled", render: () => <CreateAccount outcome="cancelled" /> },
              { label: "Failed", render: () => <CreateAccount outcome="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="The welcome page"
          copy={["The account is ready once its passkey is: show its address on Base, then Continue."]}
        />
      </KitSection>

      <KitSection
        name="Passkey sign-in"
        purpose="The one way to sign in."
        source="@bluechip/ui/components/button"
        usedIn={["auth", "recover"]}
      >
        <InContext frame="phone">
          <div className="grid w-full gap-2.5 text-center">
            <StateSwitch
              states={[
                { label: "Failed", render: () => <PasskeySignIn /> },
                {
                  label: "Browser's reason",
                  render: () => <PasskeySignIn reason="This browser has no passkey for bluechip." />
                },
                { label: "Cancelled", render: () => <PasskeySignIn outcome="cancelled" /> }
              ]}
            />
          </div>
        </InContext>
        <UsageNote
          when="Welcome and after recovery"
          props={[
            ["variant", "secondary under Create account; primary when it's the only way."],
            ["reason", "What the browser said, when it named why."]
          ]}
          copy={["A cancelled Face ID is a quiet note, not an error.", "Signed in, it goes straight on: no message."]}
        />
      </KitSection>

      <KitSection
        name="Eligibility choice"
        purpose="Where you live, asked once after the account is made."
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
              { label: "Start", render: () => <RecoverSteps step="start" /> },
              { label: "Ask", render: () => <RecoverSteps step="ask" /> },
              { label: "Cancelled", render: () => <RecoverSteps step="cancelled" /> },
              { label: "Asking", render: () => <RecoverSteps step="asking" /> },
              { label: "Waiting", render: () => <RecoverSteps step="waiting" /> },
              { label: "Ready", render: () => <RecoverSteps step="ready" /> },
              { label: "Recovering", render: () => <RecoverSteps step="recovering" /> },
              { label: "Done", render: () => <RecoverSteps step="completed" /> },
              {
                label: "Problem",
                render: () => (
                  <RecoverSteps
                    step="ready"
                    problem="It isn't time yet. Come back once the 48 hours have passed."
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the recovery page"
          copy={["Say when it can go through, and that the owner can cancel.", "Back to sign in is always there."]}
        />
      </KitSection>
    </KitPage>
  )
}
