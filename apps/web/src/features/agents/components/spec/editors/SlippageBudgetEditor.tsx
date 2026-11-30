import { configOf } from "@bluechip/domain/policies/Policy"
import { slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { withConfig } from "@bluechip/domain/policies/SpecEdits"
import { Button } from "@bluechip/ui/components/button"
import { budgetDollars, proposalLine } from "../../../model/slippageText.ts"
import { FieldEditor } from "../fields/FieldEditor.tsx"
import type { EditorProps } from "./editorProps.ts"

/**
 * The most it may lose to prices in a week, in dollars, with what bluechip proposes for its trading (1% of a week of
 * it) and a way to take that.
 */
export function SlippageBudgetEditor({ context, problemOf, onSpecChange }: EditorProps) {
  const config = configOf(context.spec.policies, slippageBudget)
  if (config === undefined) return null

  const { slippage } = context
  const differs = slippage !== undefined && slippage.proposed !== config.budgetUsdc

  return (
    <div className="grid gap-1.5">
      <FieldEditor
        field={slippageBudget.fields.budgetUsdc}
        title={slippageBudget.title}
        value={config.budgetUsdc}
        context={context}
        help="What it may lose to prices, its fills against Chainlink's, over any seven days. It frees up as the week ages."
        problem={problemOf("budgetUsdc")}
        onChange={(budgetUsdc) => onSpecChange(withConfig(context.spec, "slippageBudget", { budgetUsdc }))}
      />
      {/* Kept in its space while the check reads the proposal, so the rows below don't move. */}
      <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-label-sm text-g-500">
          {slippage === undefined ? " " : proposalLine(config.budgetUsdc, slippage)}
        </p>
        {differs ?
          (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                onSpecChange(withConfig(context.spec, "slippageBudget", { budgetUsdc: slippage.proposed }))}
            >
              Use {budgetDollars(slippage.proposed)}
            </Button>
          ) :
          null}
      </div>
    </div>
  )
}
