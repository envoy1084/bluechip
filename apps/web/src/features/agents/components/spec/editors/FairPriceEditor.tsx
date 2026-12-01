import { fairPrice } from "@bluechip/domain/policies/FairPrice"
import { formatPercent } from "@bluechip/domain/policies/Format"
import { configOf } from "@bluechip/domain/policies/Policy"
import { withConfig } from "@bluechip/domain/policies/SpecEdits"
import { FieldEditor } from "../fields/FieldEditor.tsx"
import type { EditorProps } from "./editorProps.ts"

const COLLARS: Readonly<Record<number, string>> = { 50: "Strict", 100: "Standard", 200: "Relaxed" }

/** How far from Chainlink's price a trade may fill; while markets are closed, within half that distance. */
export function FairPriceEditor({ context, problemOf, onSpecChange }: EditorProps) {
  const config = configOf(context.spec.policies, fairPrice)
  if (config === undefined) return null

  return (
    <FieldEditor
      field={fairPrice.fields.collarBps}
      value={config.collarBps}
      context={context}
      help={`Every trade stays within ${
        formatPercent(config.collarBps)
      } of Chainlink's price, and half that while markets are closed.`}
      choiceLabel={(bps) => COLLARS[bps] === undefined ? formatPercent(bps) : `${COLLARS[bps]}, ${formatPercent(bps)}`}
      problem={problemOf("collarBps")}
      onChange={(collarBps) => onSpecChange(withConfig(context.spec, "fairPrice", { collarBps: collarBps as number }))}
    />
  )
}
