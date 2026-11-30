// An agent's policies, one decision at a time (`features/agents/components/spec/SpecForm.tsx`, `RuleRow.tsx`): what it
// trades, then its limits (a preset sets them; each rule folds to a line you can open, optional rules switch on and
// off), then the fine-tuning most people leave alone. On the edit page each rule is marked against the rules in force.
import { AllocationEditor } from "@bluechip/ui/bluechip/allocation-editor"
import { PolicyGroup, PolicyRow } from "@bluechip/ui/bluechip/policy-row"
import { PresetPicker } from "@bluechip/ui/bluechip/preset-picker"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bluechip/ui/components/collapsible"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { ChangeMark } from "../agents/ChangeRows.tsx"
import { DIRECTIONS, FINE_TUNING, LIMIT_POLICIES, type PolicyExample } from "./examples.ts"
import { ChoiceField, NumberField, StockField } from "./fields.tsx"

const LOCK = <Icon name="lock" size={16} label="Every agent has this rule" className="text-g-400" />

const TRADE_SIZE_PROBLEM = "Can't be more than the daily budget ($250)."

/** One rule as a row: what it does now and its editor, or, for an optional rule it doesn't carry, what it would do. */
export function RuleRow({ policy, marked, problem }: {
  readonly policy: PolicyExample
  readonly marked: boolean
  readonly problem?: string | undefined
}) {
  const [on, setOn] = useState(policy.on)
  const [open, setOpen] = useState(false)

  return (
    <PolicyRow
      title={policy.title}
      off={!on}
      open={open}
      onOpenChange={setOpen}
      badge={marked ? <ChangeMark change={policy.change} /> : null}
      problem={problem}
      summary={on ? policy.summary : policy.offSummary ?? policy.summary}
      control={policy.required ? LOCK : (
        <Switch
          aria-label={policy.title}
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
            initial={170}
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
            initial={policy.field.value}
            max={policy.field.max}
            step={policy.field.step}
            unit={policy.field.unit}
            {...(problem === undefined ? {} : { problem })}
          />
        )}
    </PolicyRow>
  )
}

/**
 * The form. `before` marks each rule against the rules in force (the edit page); `showProblems` says what keeps it
 * from locking (a new agent's only once you try to review it).
 */
export function RulesForm({ before = false, showProblems = false, presets = true }: {
  readonly before?: boolean
  readonly showProblems?: boolean
  readonly presets?: boolean
}) {
  const [fineTuningOpen, setFineTuningOpen] = useState(false)
  const [custom, setCustom] = useState(false)

  return (
    <div className="grid min-w-0 gap-3.5">
      <PolicyGroup
        title="What it trades"
        description="The stocks it may trade."
        aside={before ? <ChangeMark change="looser" /> : undefined}
      >
        <div className="grid gap-4 px-[18px] py-4">
          <StockField initial={["NVDA", "AAPL", "MSFT", "AMD"]} />
        </div>
      </PolicyGroup>

      <PolicyGroup title="Its limits" description="Checked onchain on every trade it makes.">
        <div className="grid gap-4 border-b border-g-100 px-[18px] py-4">
          <ChoiceField label="Direction" options={DIRECTIONS} initial="both" />
          {presets ?
            (
              <div className="grid gap-2">
                <span className="text-label font-semibold text-g-800">Start from a preset</span>
                <PresetPicker
                  {...(custom ? { value: null } : { defaultValue: "balanced" })}
                  onValueChange={() => setCustom(false)}
                />
                {custom ? <p className="text-label-sm text-g-500">Custom amounts.</p> : null}
              </div>
            ) :
            null}
          <NumberField
            label="Daily budget"
            help="The most it can spend on buys in a day. Resets at 01:00, midnight UTC."
            initial={250}
            max={1000}
            step={10}
            unit="dollars"
          />
        </div>
        {LIMIT_POLICIES.map((policy) => (
          <RuleRow
            key={policy.id}
            policy={policy}
            marked={before}
            problem={showProblems && policy.id === "tradeSize" ? TRADE_SIZE_PROBLEM : undefined}
          />
        ))}
      </PolicyGroup>

      <Collapsible
        open={fineTuningOpen}
        onOpenChange={setFineTuningOpen}
        className="overflow-hidden rounded-lg bg-white shadow-e1"
      >
        <CollapsibleTrigger className="group/adv flex w-full cursor-pointer items-center justify-between gap-2 px-[18px] py-3.5 text-left hover:bg-g-50">
          <span className="grid gap-0.5">
            <span className="text-[14px] font-semibold">Fine-tuning</span>
            <span className="text-label text-g-500">
              Price checks, slippage and trades a day. Most people leave these.
            </span>
          </span>
          <Icon
            name="chevron-down"
            size={16}
            className="text-g-500 transition-transform duration-base ease-brand group-data-panel-open/adv:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-g-100">
            {FINE_TUNING.map((policy) => <RuleRow key={policy.id} policy={policy} marked={before} />)}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
