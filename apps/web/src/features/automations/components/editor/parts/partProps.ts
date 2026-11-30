import type { AutomationProblem } from "@bluechip/domain/automations/Automation"
import type { AutomationFormApi } from "../../../hooks/useAutomationForm.ts"
import type { DraftFields } from "../../../model/drafts.ts"
import type { Part } from "../../../model/problems.ts"
import type { EditorContext } from "../editorContext.ts"

/** What every part of the editor takes: the form it edits, the draft as it stands, and what's wrong with it. */
export interface PartProps {
  readonly form: AutomationFormApi
  readonly draft: DraftFields
  readonly context: EditorContext
  readonly problems: ReadonlyArray<AutomationProblem>
  /** Where each part is, for the sentence and the problems to lead to. */
  readonly idOf: (part: Part, index: number | null) => string
}
