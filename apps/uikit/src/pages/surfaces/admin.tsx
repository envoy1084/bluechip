import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { AppScreen } from "./account-frames/AppScreen.tsx"
import { OverrideForm, OverridesTable, ReasonField, SupportLookForm, SwitchesTable } from "./admin/Parts.tsx"

const NOT_BUILT = (
  <Alert variant="info">
    <AlertTitle>Not in the web app yet</AlertTitle>
    <AlertDescription>
      The admin console comes in phase 18. These are the parts it will be built from, each one of AdminApi's endpoints:
      a user's overrides, setting one, the global switches and support's look at a user's audit log.
    </AlertDescription>
  </Alert>
)

/** How the console's parts sit together on one page, until the console itself exists. */
function ConsoleParts({ tradingOff = false }: { readonly tradingOff?: boolean }) {
  return (
    <AppScreen title="Admin" sub="usr_01JDX3Q8MAYA, on the free plan" width="wide">
      {NOT_BUILT}
      <h2 className="text-title-3 font-semibold">Overrides</h2>
      <OverridesTable />
      <OverrideForm />
      <h2 className="text-title-3 font-semibold">Switches</h2>
      <SwitchesTable tradingOff={tradingOff} />
    </AppScreen>
  )
}

export function AdminPage() {
  return (
    <KitPage
      title="Admin"
      intro="The admin console isn't in the web app yet: phase 18 builds it. This page shows the base components it will be built from, against AdminApi's endpoints only. Admins sign in with a passkey of their own, never a user's; every change needs a reason and is written to the user's audit log as an admin's. Names and ids are examples."
    >
      <KitSection
        name="Screen"
        purpose="The coming console's parts on one page: a user's overrides on top of their plan, setting one with a reason, and the global switches. Not a design of the console: its layout comes with phase 18."
        source="@bluechip/ui/components/table"
        usedIn={[]}
      >
        <StateSwitch
          label="Console parts"
          states={[
            {
              label: "Everything on",
              render: () => (
                <InContext frame="page">
                  <ConsoleParts />
                </InContext>
              )
            },
            {
              label: "Trading off for a stock",
              render: () => (
                <InContext frame="page">
                  <ConsoleParts tradingOff />
                </InContext>
              )
            }
          ]}
        />
      </KitSection>

      <KitSection
        name="Overrides table"
        purpose="A user's overrides on top of their plan (GET usage, POST setOverride, POST removeOverride): the entitlement, its value, until when, why and who set it, each to remove with a reason."
        source="@bluechip/ui/components/table"
        usedIn={[]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Overrides", render: () => <OverridesTable /> },
              { label: "None", render: () => <OverridesTable empty /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Coming console only. Support may only look: changing anything answers Forbidden."
          props={[["Entitlement", "Its name in words, with its key (automations.runsPerDay) under it."]]}
        />
      </KitSection>

      <KitSection
        name="Override form"
        purpose="Setting one entitlement for one user: the entitlement, its value, until when (empty is until removed) and the reason."
        source="@bluechip/ui/components/field"
        usedIn={[]}
      >
        <InContext frame="card">
          <OverrideForm />
        </InContext>
        <UsageNote when="Coming console only. Assigning a plan (POST assignPlan) is the same form with the plan in place of the entitlement; today the only plan is free." />
      </KitSection>

      <KitSection
        name="Reason field"
        purpose="Why an admin acts, required on every change: 3 to 500 characters, kept in the audit entry."
        source="@bluechip/ui/components/textarea"
        usedIn={[]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Filled", render: () => <ReasonField /> },
              { label: "Too short", render: () => <ReasonField invalid /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="In every admin change and in support's look. Built here from Field and Textarea; a dedicated reason field is being added to @bluechip/ui separately."
          copy={["Say whose log it goes to: Written to the user's audit log with your name."]}
        />
      </KitSection>

      <KitSection
        name="Switches table"
        purpose="The global switches (GET switches, POST setSwitch): trading, sponsored gas, automations, the assistant and the Telegram bot, each on, or off with why and who turned it off. Trading can be off for some stocks only."
        source="@bluechip/ui/components/switch"
        usedIn={[]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "All on", render: () => <SwitchesTable /> },
              { label: "Trading off for NVDA", render: () => <SwitchesTable tradingOff /> }
            ]}
          />
        </InContext>
        <UsageNote when="Coming console only. Turning one off asks for the reason first; a switched-off feature refuses with Paused, never half-runs." />
      </KitSection>

      <KitSection
        name="Support look"
        purpose="Support's read-only look at a user's audit log (GET audit), with the reason for looking, which is written to that log as support.view."
        source="@bluechip/ui/components/input"
        usedIn={[]}
      >
        <InContext frame="card">
          <SupportLookForm />
        </InContext>
        <UsageNote when="Coming console only. Support never acts as the user." />
      </KitSection>
    </KitPage>
  )
}
