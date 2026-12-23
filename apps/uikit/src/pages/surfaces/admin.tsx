import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Button } from "@bluechip/ui/components/button"
import { Form } from "@bluechip/ui/components/field"
import { useState } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { FeedbackInbox, UsersList } from "./admin/Directory.tsx"
import { type Override, OverrideForm, OVERRIDES, OverridesTable } from "./admin/Overrides.tsx"
import { SwitchesTable } from "./admin/Switches.tsx"
import { AuditTrail, NameModeration, PlanSection } from "./admin/UserParts.tsx"

/** A user's overrides with the form that sets one; setting or removing changes the table. */
function Overrides({ support = false, failing = false, empty = false }: Readonly<{
  support?: boolean
  failing?: boolean
  empty?: boolean
}>) {
  const [overrides, setOverrides] = useState<ReadonlyArray<Override>>(empty ? [] : OVERRIDES)
  return (
    <div className="grid grid-cols-1 gap-[18px]">
      <OverridesTable
        overrides={overrides}
        support={support}
        failing={failing}
        onRemove={(key) => setOverrides(overrides.filter((each) => each.key !== key))}
      />
      <OverrideForm
        support={support}
        failing={failing}
        onSet={(set) => setOverrides([set, ...overrides.filter((each) => each.key !== set.key)])}
      />
    </div>
  )
}

/** The reason field alone, in a form that won't submit while it's empty. */
function ReasonExample() {
  const [saved, setSaved] = useState(false)
  return (
    <Form onFormSubmit={() => setSaved(true)}>
      <AdminReasonField placeholder="Asked for more agents in support #4127" />
      <Button type="submit" className="justify-self-start">{saved ? "Saved" : "Save"}</Button>
    </Form>
  )
}

export function AdminPage() {
  return (
    <KitPage
      title="Admin"
      intro="The admin console's parts: finding a user, their plan, overrides, name and audit log, the switches, and feedback. Admins change things with a reason; support may only look."
    >
      <KitSection
        name="Users"
        purpose="Finding someone by id, account address or the start of their name."
        source="@bluechip/ui/components/input-group"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Found", render: () => <UsersList /> },
              { label: "Loading", render: () => <UsersList state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote when="The console's first page" copy={["Nobody matches: say what to search by."]} />
      </KitSection>

      <KitSection
        name="Their plan"
        purpose="A user's plan with their overrides on top, what they've used, and moving them to another plan."
        source="@bluechip/ui/bluechip/plan-card"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Admin", render: () => <PlanSection /> },
              { label: "Support", render: () => <PlanSection support /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Overrides"
        purpose="A different value for one of a user's limits, with why, until a day or until removed."
        source="@bluechip/ui/components/table"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Some", render: () => <Overrides /> },
              { label: "None", render: () => <Overrides empty /> },
              { label: "Fails", render: () => <Overrides failing /> },
              { label: "Support", render: () => <Overrides support /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Admins only; support sees why every change is off"
          copy={["Removing one asks why first.", "The value is typed in its own unit: dollars, minutes, days."]}
        />
      </KitSection>

      <KitSection
        name="Name moderation"
        purpose="For abuse: clearing a user's public bio, or deleting their name so anyone may claim it."
        source="@bluechip/ui/components/select"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Admin", render: () => <NameModeration /> },
              { label: "No name", render: () => <NameModeration noName /> },
              { label: "Support", render: () => <NameModeration support /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Their audit log"
        purpose="A user's audit log, as written, opened only with a reason that's written to it."
        source="@bluechip/ui/bluechip/admin-reason-field"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Ask", render: () => <AuditTrail /> },
              { label: "Fails", render: () => <AuditTrail failing /> }
            ]}
          />
        </InContext>
        <UsageNote when="Admins and support" copy={["Each page opened is a look in their log."]} />
      </KitSection>

      <KitSection
        name="Switches"
        purpose="Parts of bluechip turned off for everyone, with what they stop and why."
        source="@bluechip/ui/components/switch"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <SwitchesTable /> },
              { label: "Fails", render: () => <SwitchesTable failing /> },
              { label: "Loading", render: () => <SwitchesTable state="loading" /> },
              { label: "Error", render: () => <SwitchesTable state="error" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Turning one off or back on"
          copy={["Ask for the reason either way.", "Trading may stop only some stocks: empty stops every stock."]}
        />
      </KitSection>

      <KitSection
        name="Feedback inbox"
        purpose="What users, the assistant and bluechip itself reported, with what it was about."
        source="@bluechip/ui/bluechip/filter-tabs"
      >
        <InContext frame="page" className="grid min-w-0 grid-cols-1">
          <StateSwitch
            states={[
              { label: "Admin", render: () => <FeedbackInbox /> },
              { label: "Support", render: () => <FeedbackInbox support /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Admin reason field"
        purpose="Why an admin acts, required on every change and every look."
        source="@bluechip/ui/bluechip/admin-reason-field"
      >
        <InContext frame="card">
          <ReasonExample />
        </InContext>
        <UsageNote
          when="In every admin change"
          props={[["limit", "500 characters by default."], ["description", "Where it's kept: the user's audit log."]]}
        />
      </KitSection>
    </KitPage>
  )
}
