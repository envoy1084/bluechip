import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { faceId, faceIdCancelled } from "./account-frames/faceId.ts"
import { OnboardingFrame } from "./account-frames/Onboarding.tsx"
import {
  EligibilityChoice,
  EligibilityScreen,
  PasskeySignIn,
  RecoverScreen,
  WelcomeScreen
} from "./sign-in/Screens.tsx"

export function SignInPage() {
  return (
    <KitPage
      title="Sign-in and recovery"
      intro="The welcome page, eligibility and account recovery, as the web app's auth and recover features lay them out. Sign-in has no page of its own: /signin goes to the welcome page. Every address and date is an example, and Face ID is simulated."
    >
      <KitSection
        name="Screen"
        purpose="The welcome page makes an account with Face ID or signs in with a passkey; eligibility asks where you live before you add cash; recovery brings an account back with its recovery key, 48 hours after it asks."
        source="@bluechip/ui/components/button"
        usedIn={["auth", "recover"]}
      >
        <StateSwitch
          label="Ways in"
          states={[
            {
              label: "Welcome",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <WelcomeScreen state="start" />
                </InContext>
              )
            },
            {
              label: "Not created",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <WelcomeScreen state="failed" />
                </InContext>
              )
            },
            {
              label: "Account ready",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <WelcomeScreen state="created" />
                </InContext>
              )
            },
            {
              label: "Eligibility",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <EligibilityScreen />
                </InContext>
              )
            },
            {
              label: "In the US",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <EligibilityScreen initial="us" />
                </InContext>
              )
            },
            {
              label: "Recover",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <RecoverScreen step="start" />
                </InContext>
              )
            },
            {
              label: "Recovery waiting",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <RecoverScreen step="waiting" />
                </InContext>
              )
            },
            {
              label: "Desktop",
              render: () => (
                <InContext frame="page">
                  <WelcomeScreen state="start" />
                </InContext>
              )
            }
          ]}
        />
      </KitSection>

      <KitSection
        name="Passkey sign-in"
        purpose="The one way to sign in: Sign in with passkey, then home (or eligibility, until it's answered). A cancelled Face ID is a quiet note, not an error."
        source="@bluechip/ui/components/button"
        usedIn={["auth", "recover"]}
      >
        <InContext frame="phone" className="grid gap-2.5">
          <StateSwitch
            states={[
              {
                label: "Ready",
                render: () => (
                  <div className="grid gap-2.5">
                    <PasskeySignIn />
                  </div>
                )
              },
              {
                label: "Cancelled",
                render: () => (
                  <div className="grid gap-2.5">
                    <PasskeySignIn state="cancelled" />
                  </div>
                )
              },
              {
                label: "Failed",
                render: () => (
                  <div className="grid gap-2.5">
                    <PasskeySignIn state="failed" />
                  </div>
                )
              },
              {
                label: "After recovery",
                render: () => (
                  <div className="grid gap-2.5">
                    <PasskeySignIn variant="primary" label="Sign in with your new passkey" />
                  </div>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the welcome page under Create account with Face ID, and at the end of a recovery. Large and full width."
          props={[["variant", "secondary beside Create account; primary when it's the only way on."], [
            "label",
            "Sign in with passkey, or what it signs in with."
          ]]}
          copy={["A failure says what to try: Try again, or create an account if this device has no bluechip passkey."]}
        />
      </KitSection>

      <KitSection
        name="Passkey button"
        purpose="Face ID for one action: it waits while the passkey asks, checks once it's done, and goes back if Face ID is cancelled."
        source="@bluechip/ui/bluechip/passkey-button"
        usedIn={["assistant", "intents", "security", "agents"]}
      >
        <InContext frame="card" className="flex flex-wrap gap-2">
          <PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Approve with Face ID</PasskeyButton>
          <PasskeyButton doneLabel="Sent" onAuthenticate={faceIdCancelled}>Cancelled Face ID</PasskeyButton>
          <PasskeyButton method="fingerprint" doneLabel="Sent" onAuthenticate={faceId}>
            Approve with your fingerprint
          </PasskeyButton>
        </InContext>
        <UsageNote
          when="For every action signed with a passkey: a trade, locking or changing an agent, an owner change. Signing in uses a plain large Button with the Face ID icon instead."
          props={[["onAuthenticate", "Asks for Face ID and does the action; rejecting shows it didn't."], [
            "doneLabel",
            "What it says once it's done: Sent."
          ]]}
          copy={["Say what it does and how: Buy with Face ID, Remove with Face ID."]}
        />
      </KitSection>

      <KitSection
        name="Setup progress"
        purpose="The onboarding frame's header: the lockup, then Account, Eligibility and Add cash, done steps checked. Under it, one centred column and the eligibility fine print."
        source="@bluechip/ui/bluechip/logo"
        usedIn={["auth", "funding", "recover", "legal"]}
      >
        <InContext frame="page">
          <StateSwitch
            states={[
              {
                label: "Account",
                render: () => (
                  <OnboardingFrame step="Account">
                    <p className="text-g-500">The step's column.</p>
                  </OnboardingFrame>
                )
              },
              {
                label: "Eligibility",
                render: () => (
                  <OnboardingFrame step="Eligibility">
                    <p className="text-g-500">The step's column.</p>
                  </OnboardingFrame>
                )
              },
              {
                label: "Add cash",
                render: () => (
                  <OnboardingFrame step="Add cash">
                    <p className="text-g-500">The step's column.</p>
                  </OnboardingFrame>
                )
              },
              {
                label: "No steps",
                render: () => (
                  <OnboardingFrame>
                    <p className="text-g-500">Recovery and the legal pages.</p>
                  </OnboardingFrame>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote when="Every page before you're in, and the legal pages (wide). On a phone only the current step keeps its name." />
      </KitSection>

      <KitSection
        name="Eligibility choice"
        purpose="Where you live, as two radio cards. A US answer is saved as soon as it's picked and offers only Sign out; the other is saved with Continue."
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
        <UsageNote
          when="Once, after the account is made, and again for anyone who signs in before answering."
          copy={["No way on, but a way out: say nothing was moved, and offer Sign out."]}
        />
      </KitSection>

      <KitSection
        name="Recovery steps"
        purpose="Where a recovery stands, as a page-size Outcome with the one thing to do next: ask, wait out the 48 hours, recover, then sign in with the new passkey."
        source="@bluechip/ui/bluechip/outcome"
        usedIn={["recover"]}
      >
        <InContext frame="phone" className="overflow-hidden p-0">
          <StateSwitch
            states={[
              { label: "Ask", render: () => <RecoverScreen step="ask" /> },
              { label: "Waiting", render: () => <RecoverScreen step="waiting" /> },
              { label: "Ready", render: () => <RecoverScreen step="ready" /> },
              { label: "Recovered", render: () => <RecoverScreen step="completed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Only on the recovery page, from a device with none of the account's passkeys. While Base takes a step it reads Base takes it in a few seconds."
          copy={["Say when it can go through, and that the owner can cancel until then."]}
        />
      </KitSection>
    </KitPage>
  )
}
