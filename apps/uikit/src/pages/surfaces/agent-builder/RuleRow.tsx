// One rule as a row (`features/agents/components/spec/RuleRow.tsx`): what it does now, opened to change it; on the
// edit page it's marked against the rule in force.
import { AllocationEditor } from "@bluechip/ui/bluechip/allocation-editor"
import { PolicyRow } from "@bluechip/ui/bluechip/policy-row"
import { NumberField } from "@bluechip/ui/components/fields/number-field"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { ChangeMark } from "../agents/ChangeRows.tsx"
import type { PolicyExample } from "./examples.ts"

const LOCK = <Icon name="lock" size={16} label="Every agent has this rule" className="text-g-400" />

/** One rule as a row: what it does now and its editor, or, for an optional rule it doesn't carry, what it would do. */
export function RuleRow({ policy, marked, problem }: {
  readonly policy: PolicyExample
  readonly marked: boolean
  readonly problem?: string | undefined
}) {
  const [on, setOn] = useState(policy.on)
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(policy.id === "stopLossFloor" ? 170 : policy.field?.value ?? 0)

  return (
    <PolicyRow
      title={policy.title}
      off={!on}
      open={open}
      onOpenChange={setOpen}
      badge={marked ? <ChangeMark change={policy.change} /> : null}
      help={policy.help}
      problem={problem}
      summary={on ? policy.summary : policy.offSummary ?? policy.summary}
      control={policy.required ? LOCK : (
        <Switch
          aria-label={policy.title}
          title={policy.note}
          aria-description={policy.note}
          checked={on}
          onCheckedChange={(checked) => {
            setOn(checked)
            setOpen(checked)
          }}
        />
      )}
    >
      {policy.id === "rebalance" ?
        (
          <div className="grid gap-1.5">
            <span className="text-[13.5px] font-medium text-g-700">Target mix</span>
            <AllocationEditor
              defaultValue={[{ symbol: "NVDA", target: 30 }, { symbol: "AAPL", target: 30 }, {
                symbol: "MSFT",
                target: 30
              }]}
              cap={30}
              reserve={10}
              className="max-w-none px-0 py-0 shadow-none"
            />
          </div>
        ) :
        policy.id === "stopLossFloor" ?
        (
          <NumberField
            label="Apple floor"
            help="It sells Apple only at or under this price."
            value={value}
            onChange={setValue}
            min={0}
            max={400}
            step={5}
            unit="dollars"
          />
        ) :
        policy.field === undefined ?
        <p className="text-label-sm text-g-500">bluechip sets this for every agent.</p> :
        (
          <NumberField
            label={policy.field.label}
            labelHidden={policy.field.label === policy.title}
            value={value}
            onChange={setValue}
            min={0}
            max={policy.field.max}
            step={policy.field.step}
            unit={policy.field.unit}
            problem={problem}
          />
        )}
    </PolicyRow>
  )
}
