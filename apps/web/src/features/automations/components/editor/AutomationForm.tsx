import { StepThread } from "./EditorSection.tsx"
import { ActionPart } from "./parts/ActionPart.tsx"
import { ConditionsPart } from "./parts/ConditionsPart.tsx"
import type { PartProps } from "./parts/partProps.ts"
import { SettingsPart } from "./parts/SettingsPart.tsx"
import { TriggerPart } from "./parts/TriggerPart.tsx"

/**
 * An automation as three steps read like a recipe, threaded from one to the next: when it starts (a tile per
 * trigger), only if what (a row per check), then what it does (a tile per action); the rest of its settings folded
 * away. Each pick starts from the catalog's defaults, and what can't run for its agent says why instead.
 */
export function AutomationForm(
  { settingsSummary, ...part }: PartProps & {
    /** The settings in words, shown on the folded section. */
    readonly settingsSummary: ReadonlyArray<string>
  }
) {
  return (
    <div className="grid min-w-0">
      <TriggerPart {...part} />
      <StepThread />
      <ConditionsPart {...part} />
      <StepThread />
      <ActionPart {...part} />
      <StepThread />
      <SettingsPart {...part} summary={settingsSummary} />
    </div>
  )
}
