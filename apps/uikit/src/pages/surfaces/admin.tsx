import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Button } from "@bluechip/ui/components/button"
import { Form } from "@bluechip/ui/components/field"
import { useState } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import {
  type Override,
  OverrideForm,
  OVERRIDES,
  OverridesTable,
  SupportLookForm,
  SwitchesTable
} from "./admin/Parts.tsx"

/** A user's overrides with the form that sets one; setting or removing changes the table. */
function Overrides() {
  const [overrides, setOverrides] = useState<ReadonlyArray<Override>>(OVERRIDES)
  return (
    <div className="grid grid-cols-1 gap-[18px]">
      <OverridesTable
        overrides={overrides}
        onRemove={(key) => setOverrides(overrides.filter((each) => each.key !== key))}
      />
      <OverrideForm onSet={(set) => setOverrides([set, ...overrides.filter((each) => each.key !== set.key)])} />
    </div>
  )
}

/** The reason field alone, in a form that won't submit while it's empty. */
function ReasonExample() {
  const [saved, setSaved] = useState(false)
  return (
    <Form onFormSubmit={() => setSaved(true)}>
      <AdminReasonField placeholder="Asked for more agents for a demo" />
      <Button type="submit" className="justify-self-start">{saved ? "Saved" : "Save"}</Button>
    </Form>
  )
}

export function AdminPage() {
  return (
    <KitPage title="Admin" intro="The parts the admin console will be built from.">
      <KitSection
        name="Overrides"
        purpose="Entitlements set for one user, on top of their plan."
        source="@bluechip/ui/components/table"
      >
        <InContext frame="card" className="grid min-w-0 grid-cols-1">
          <Overrides />
        </InContext>
        <UsageNote when="Admins only; support may only look" />
      </KitSection>

      <KitSection
        name="Switches"
        purpose="Parts of bluechip turned off for everyone."
        source="@bluechip/ui/components/switch"
      >
        <InContext frame="card" className="grid min-w-0 grid-cols-1">
          <SwitchesTable initiallyOff={["trading"]} />
        </InContext>
        <UsageNote when="Turning one off" copy={["Ask for the reason before it goes off."]} />
      </KitSection>

      <KitSection
        name="Admin reason field"
        purpose="Why an admin acts, required on every change."
        source="@bluechip/ui/bluechip/admin-reason-field"
      >
        <InContext frame="card">
          <ReasonExample />
        </InContext>
        <UsageNote
          when="In every admin change"
          props={[["limit", "500 characters by default."], [
            "description",
            "Where it's kept; the user's security log."
          ]]}
        />
      </KitSection>

      <KitSection
        name="Support look"
        purpose="Support reads a user's audit log, never acts."
        source="@bluechip/ui/components/field"
      >
        <InContext frame="card">
          <SupportLookForm />
        </InContext>
      </KitSection>
    </KitPage>
  )
}
