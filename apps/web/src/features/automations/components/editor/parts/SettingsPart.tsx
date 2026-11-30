import { SettingsSection } from "../SettingsSection.tsx"
import type { PartProps } from "./partProps.ts"

/** More settings: how often it may run and when it stays quiet, folded away with what they come to in words. */
export function SettingsPart(
  { form, draft, context, problems, idOf, summary }: PartProps & {
    /** The settings in words, shown on the folded section. */
    readonly summary: ReadonlyArray<string>
  }
) {
  return (
    <form.Field name="settings">
      {(field) => (
        <SettingsSection
          id={idOf("settings", null)}
          draft={{ ...draft, settings: field.state.value }}
          zone={context.zone}
          summary={summary}
          problem={problems.find((problem) => problem.part === "settings")?.message}
          onChange={field.handleChange}
        />
      )}
    </form.Field>
  )
}
