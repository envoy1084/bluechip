// The automations page's sections for the editor: ideas to start from, its steps, its sentence and Save.
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AutomationForm } from "./Editor.tsx"
import { EditorSummary, type Reading, SaveBar, SaveProblems } from "./EditorSave.tsx"
import { StarterPicker } from "./EditorSteps.tsx"

export function StepsSection() {
  return (
    <KitSection
      name="Editor steps"
      purpose="When, only if, then: read like a recipe."
      source="@bluechip/ui/components/radio-group"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Ideas",
            render: () => (
              <InContext>
                <StarterPicker />
              </InContext>
            )
          },
          {
            label: "Steps",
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
      <UsageNote when="Copy" copy={["What can't run for its agent says why on its tile."]} />
    </KitSection>
  )
}

/** The sentence and Save at a reading; Try again checks it again. */
function SaveDemo({ initial }: { readonly initial: Reading }) {
  const [reading, setReading] = useState(initial)

  const retry = () => {
    setReading("checking")
    setTimeout(() => setReading("ready"), 900)
  }

  return (
    <InContext className="grid max-w-[420px] gap-3">
      <EditorSummary whoTrades="Nimbus" />
      <SaveProblems reading={reading} onRetry={retry} />
      <SaveBar reading={reading} saveLabel="Save automation" />
    </InContext>
  )
}

export function SummarySection() {
  return (
    <KitSection
      name="Editor summary"
      purpose="What it will do, then Save."
      source="@bluechip/ui/components/button + kbd"
      usedIn={["automations"]}
    >
      <StateSwitch
        states={(["ready", "checking", "problems", "failed", "limited"] as const).map((reading) => ({
          label: {
            ready: "Ready",
            checking: "Checking",
            problems: "Something to fix",
            failed: "Not checked",
            limited: "The plan's limit"
          }[reading],
          render: () => <SaveDemo initial={reading} />
        }))}
      />
      <UsageNote
        when="Copy"
        copy={["Each phrase leads to the part it says.", "Left empty, its name is what it does."]}
      />
    </KitSection>
  )
}
