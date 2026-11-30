import type { Action } from "@bluechip/domain/automations/Automation"
import { ACTION_EXAMPLES } from "../../../model/automationText.ts"
import { catalogOf, freshEntry } from "../../../model/drafts.ts"
import { hasProblemIn, problemAt } from "../../../model/problems.ts"
import { EditorSection } from "../EditorSection.tsx"
import { EntryChoice } from "../EntryChoice.tsx"
import { EntryEditor } from "../EntryEditor.tsx"
import type { PartProps } from "./partProps.ts"
import { PickedFields } from "./PickedFields.tsx"

/** Then: what it does, a tile per action, the picked one's fields under them. */
export function ActionPart({ form, context, problems, idOf }: PartProps) {
  const stock = context.stocks[0]!.symbol

  return (
    <EditorSection
      id={idOf("action", null)}
      step={3}
      title="Then"
      question="What should it do?"
      problem={hasProblemIn(problems, "action")}
    >
      <form.Field name="action">
        {(field) => (
          <>
            <EntryChoice
              label="Action"
              value={field.state.value.type}
              entries={catalogOf("action")}
              examples={ACTION_EXAMPLES}
              context={context.check}
              onChange={(type) => field.handleChange(freshEntry("action", type, stock, context.check) as Action)}
            />
            <PickedFields
              kind="action"
              type={field.state.value.type}
              problem={problemAt(problems, "action", null, null)}
            >
              <EntryEditor
                kind="action"
                value={field.state.value}
                context={context}
                problemOf={(name) => problemAt(problems, "action", null, name)}
                onChange={(action) => field.handleChange(action as Action)}
              />
            </PickedFields>
          </>
        )}
      </form.Field>
    </EditorSection>
  )
}
