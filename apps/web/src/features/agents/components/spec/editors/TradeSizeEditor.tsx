import { formatDollars } from "@bluechip/domain/policies/Format"
import { configOf } from "@bluechip/domain/policies/Policy"
import { withConfig } from "@bluechip/domain/policies/SpecEdits"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { FieldEditor } from "../fields/FieldEditor.tsx"
import type { EditorProps } from "./editorProps.ts"

/** The most it trades at once on its own: bigger trades ask you. The smallest it bothers with stays bluechip's. */
export function TradeSizeEditor({ context, problemOf, onSpecChange }: EditorProps) {
  const config = configOf(context.spec.policies, tradeSize)
  if (config === undefined) return null

  return (
    <FieldEditor
      field={tradeSize.fields.maxPerTrade}
      value={config.maxPerTrade}
      context={context}
      help={`Up to ${formatDollars(config.maxPerTrade)} at once. Anything bigger asks you.`}
      problem={problemOf("maxPerTrade")}
      onChange={(maxPerTrade) =>
        onSpecChange(
          withConfig(context.spec, "tradeSize", { ...config, maxPerTrade: maxPerTrade as typeof config.maxPerTrade })
        )}
    />
  )
}
