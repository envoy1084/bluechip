import type { AssistantModel } from "@bluechip/domain/assistant/Models"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"

const NAMES: Record<AssistantModel, string> = { standard: "Standard", small: "Quick" }

/** Which of the assistant's models answers: the standard one, or the quick one, which spends less of your budget. */
export function ModelPicker(
  { model, onChange, disabled = false }: Readonly<{
    model: AssistantModel
    onChange: (model: AssistantModel) => void
    disabled?: boolean
  }>
) {
  return (
    <Select
      value={model}
      disabled={disabled}
      onValueChange={(value) => value !== null && onChange(value as AssistantModel)}
    >
      <SelectTrigger size="sm" aria-label={`Assistant model: ${NAMES[model]}`} className="w-auto gap-1.5">
        <SelectValue>{() => NAMES[model]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="standard">Standard</SelectItem>
        <SelectItem value="small">Quick</SelectItem>
      </SelectContent>
    </Select>
  )
}
