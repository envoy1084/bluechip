import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { useForm } from "@tanstack/react-form"
import * as Schema from "effect/Schema"
import type { DraftFields } from "../model/drafts.ts"

// The draft as the editor holds it, checked by the domain's own schema on its values (`toType`): its name may still be
// empty, since it is then named after what it does.
const EditedAutomation = Schema.toStandardSchemaV1(
  Schema.toType(Schema.Struct({ ...AutomationDraft.fields, name: Schema.String.check(Schema.isMaxLength(60)) }))
)

/**
 * The automation editor's form: its parts as fields (name, trigger, conditions, action, settings), checked against
 * the domain's schema on every change; `onSubmit` saves them. bluechip's reading of the draft runs beside it
 * (`useAutomationCheck`).
 */
export const useAutomationForm = (
  initial: DraftFields,
  { onSubmit, onChange }: { readonly onSubmit: (fields: DraftFields) => Promise<void>; readonly onChange: () => void }
) =>
  useForm({
    defaultValues: initial,
    validators: { onChange: EditedAutomation },
    listeners: { onChange },
    onSubmit: ({ value }) => onSubmit(value)
  })

/** The form, as the editor's parts take it. */
export type AutomationFormApi = ReturnType<typeof useAutomationForm>
