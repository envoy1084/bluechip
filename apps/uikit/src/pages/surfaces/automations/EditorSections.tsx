// The automations page's sections for the editor: its ideas, its steps, its sentence, Save, and the edit sheet.
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { EditorSummary, SaveBar } from "./EditorSave.tsx"
import { StarterPicker } from "./EditorSteps.tsx"
import { AutomationEditor, AutomationForm } from "./NewAutomationScreen.tsx"

export function StarterSection() {
  return (
    <KitSection
      name="Starter picker"
      purpose="Ideas to start a new automation from, each with its picture and what it does: picking one fills in the three steps, which stay yours to change."
      source="@bluechip/ui/components/radio-group"
      usedIn={["automations"]}
    >
      <InContext>
        <StarterPicker />
      </InContext>
      <UsageNote when="Above the steps of a new automation on a page; never in a sheet." />
    </KitSection>
  )
}

export function StepsSection() {
  return (
    <KitSection
      name="Editor steps"
      purpose="An automation as three steps read like a recipe, threaded from one to the next: When (a tile per trigger), Only if (a row per check), Then (a tile per action), and the rest of its settings folded away."
      source="@bluechip/ui/components/radio-group + collapsible"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Ready",
            render: () => (
              <InContext>
                <AutomationForm />
              </InContext>
            )
          },
          {
            label: "Something to fix",
            render: () => (
              <InContext>
                <AutomationForm problem />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="The automation editor's form. Each pick starts from the catalog's defaults; what can't run for its agent says why on its tile." />
    </KitSection>
  )
}

export function SummarySection() {
  return (
    <KitSection
      name="Editor summary"
      purpose="What it will do as you set it: the sentence, each phrase leading to the part it says and the one just changed marked; its settings as chips; then its name and who trades."
      source="@bluechip/ui/components/input"
      usedIn={["automations"]}
    >
      <InContext className="max-w-[400px]">
        <EditorSummary whoTrades="Nimbus" />
      </InContext>
      <UsageNote
        when="Beside the form on a page, above it in a sheet."
        copy={["Left empty, its name is what it does."]}
      />
    </KitSection>
  )
}

export function SaveBarSection() {
  return (
    <KitSection
      name="Save bar"
      purpose="Save, always in reach: where the draft stands (checking, ready, or how many things to fix), Cancel, and Save, which ⌘ or Ctrl with Enter presses too."
      source="@bluechip/ui/components/button + kbd"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={(["ready", "checking", "problems", "failed"] as const).map((reading) => ({
          label: { ready: "Ready", checking: "Checking", problems: "Something to fix", failed: "Not checked" }[reading],
          render: () => (
            <InContext className="max-w-[400px]">
              <SaveBar reading={reading} saveLabel="Save automation" stacked={false} />
            </InContext>
          )
        }))}
      />
      <UsageNote when="In the editor's side column on a wide page, floating at the bottom on a narrow one." />
    </KitSection>
  )
}

export function EditSheetSection() {
  return (
    <KitSection
      name="Edit sheet"
      purpose="Editing an automation on its page: the editor in one column in a sheet, the sentence first and Save at the bottom."
      source="@bluechip/ui/components/sheet"
      usedIn={["automations", "agents"]}
    >
      <InContext frame="sheet">
        <div className="grid gap-1 pb-4">
          <h3 className="text-[17px] font-semibold">Edit Buy the dip</h3>
          <p className="text-label text-g-500">Changes count from its next run.</p>
        </div>
        <AutomationEditor reading="ready" compact saveLabel="Save changes" />
      </InContext>
      <UsageNote when="Edit on an automation's page, and Change on a template's automation in the new agent's review (saved as Keep these changes)." />
    </KitSection>
  )
}
