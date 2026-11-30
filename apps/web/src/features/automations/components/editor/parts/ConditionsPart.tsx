import { hasProblemIn, problemAt } from "../../../model/problems.ts"
import { ConditionRows } from "../ConditionRows.tsx"
import { EditorSection } from "../EditorSection.tsx"
import type { PartProps } from "./partProps.ts"

/** Only if: the checks that must all hold, optional. */
export function ConditionsPart({ form, context, problems, idOf }: PartProps) {
  return (
    <EditorSection
      id={idOf("conditions", null)}
      step={2}
      title="Only if"
      question="Anything that must be true?"
      problem={hasProblemIn(problems, "conditions")}
      aside={<span className="text-label-sm font-medium text-g-500">Optional</span>}
    >
      <form.Field name="conditions">
        {(field) => (
          <ConditionRows
            conditions={field.state.value}
            context={context}
            problemOf={(index) => (name) => problemAt(problems, "conditions", index, name)}
            idOf={(index) => idOf("conditions", index)}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    </EditorSection>
  )
}
