import type { Trigger } from "@bluechip/domain/automations/Automation"
import { TRIGGER_EXAMPLES } from "../../../model/automationText.ts"
import { catalogOf, freshEntry } from "../../../model/drafts.ts"
import { hasProblemIn, problemAt } from "../../../model/problems.ts"
import { EditorSection } from "../EditorSection.tsx"
import { EntryChoice } from "../EntryChoice.tsx"
import { EntryEditor } from "../EntryEditor.tsx"
import type { PartProps } from "./partProps.ts"
import { PickedFields } from "./PickedFields.tsx"

/** When: what starts it, a tile per trigger, the picked one's fields under them. */
export function TriggerPart({ form, context, problems, idOf }: PartProps) {
  const stock = context.stocks[0]!.symbol

  return (
    <EditorSection
      id={idOf("trigger", null)}
      step={1}
      title="When"
      question="What starts it?"
      problem={hasProblemIn(problems, "trigger")}
    >
      <form.Field name="trigger">
        {(field) => (
          <>
            <EntryChoice
              label="Trigger"
              value={field.state.value.type}
              entries={catalogOf("trigger")}
              examples={TRIGGER_EXAMPLES}
              context={context.check}
              onChange={(type) => field.handleChange(freshEntry("trigger", type, stock) as Trigger)}
            />
            <PickedFields
              kind="trigger"
              type={field.state.value.type}
              problem={problemAt(problems, "trigger", null, null)}
            >
              <EntryEditor
                kind="trigger"
                value={field.state.value}
                context={context}
                problemOf={(name) => problemAt(problems, "trigger", null, name)}
                onChange={(trigger) => field.handleChange(trigger as Trigger)}
              />
            </PickedFields>
          </>
        )}
      </form.Field>
    </EditorSection>
  )
}
