// The automation editor (`features/automations/components/editor/AutomationEditor.tsx`, `AutomationForm.tsx`): its
// three steps and settings, threaded, and in one column the sentence it will do, then Save.
import { Button } from "@bluechip/ui/components/button"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { NumberField } from "@bluechip/ui/components/fields/number-field"
import { ToggleField } from "@bluechip/ui/components/fields/toggle-field"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { EditorSummary, type Reading, SaveBar, SaveProblems } from "./EditorSave.tsx"
import {
  CheckRow,
  EditorSection,
  EntryChoice,
  type EntryOption,
  PickedFields,
  SettingsSection,
  StepThread
} from "./EditorSteps.tsx"

const TRIGGER_OPTIONS: ReadonlyArray<EntryOption> = [
  { type: "schedule", icon: "calendar", title: "On a schedule", example: "Every Monday at 10:00" },
  { type: "priceMove", icon: "chart-down", title: "Price move", example: "A stock falls 10% from its high" },
  { type: "priceCross", icon: "flag", title: "Price crosses a level", example: "A stock goes above a price you set" },
  {
    type: "drift",
    icon: "scales",
    title: "Mix drifts",
    example: "Your mix drifts from its target",
    unavailable: "Give the agent a target mix first."
  },
  { type: "portfolio", icon: "pie", title: "Portfolio level", example: "Cash falls under 10% of your portfolio" },
  { type: "news", icon: "news", title: "News", example: "A story about a stock or topic you pick" }
]

const ACTION_OPTIONS: ReadonlyArray<EntryOption> = [
  { type: "buy", icon: "plus", title: "Buy", example: "Buy a dollar amount of stocks you pick" },
  { type: "sell", icon: "minus", title: "Sell", example: "Sell a dollar amount of a stock" },
  {
    type: "sellShare",
    icon: "pie",
    title: "Sell part of a holding",
    example: "Sell a quarter, half or all of a holding"
  },
  {
    type: "rebalance",
    icon: "scales",
    title: "Rebalance",
    example: "Trade back to the target mix",
    unavailable: "Give the agent a target mix first."
  },
  { type: "notify", icon: "bell", title: "Tell me", example: "Send you a message" },
  { type: "ask", icon: "face-id", title: "Ask me first", example: "Propose a trade for your Face ID" }
]

const STOCK_OPTIONS = [
  { value: "NVDA", label: "Nvidia" },
  { value: "AAPL", label: "Apple" },
  { value: "AMD", label: "AMD" }
] as const

const REFERENCE_OPTIONS = [
  { value: "previousClose", label: "Its last close" },
  { value: "open", label: "Today's open" },
  { value: "trailingHigh", label: "Its high" },
  { value: "price", label: "Its price now" }
] as const

/** The waits between runs the settings offer, in minutes; a plan's least wait leaves the shorter ones out. */
const COOLDOWNS = [
  { value: 0, label: "No wait" },
  { value: 15, label: "15 min" },
  { value: 60, label: "1 hour" },
  { value: 240, label: "4 hours" },
  { value: 1440, label: "1 day" },
  { value: 10_080, label: "1 week" }
] as const

/** The three steps and the settings, threaded from one to the next. */
export function AutomationForm({ problem = false }: { readonly problem?: boolean }) {
  const [stock, setStock] = useState<(typeof STOCK_OPTIONS)[number]["value"]>("NVDA")
  const [reference, setReference] = useState<(typeof REFERENCE_OPTIONS)[number]["value"]>("trailingHigh")
  const [fall, setFall] = useState(10)
  const [amount, setAmount] = useState(problem ? 300 : 100)
  const [wait, setWait] = useState<(typeof COOLDOWNS)[number]["value"]>(1440)
  const [stopAfter, setStopAfter] = useState(true)
  const [runs, setRuns] = useState(5)
  const [checks, setChecks] = useState(1)

  return (
    <div className="grid min-w-0">
      <EditorSection step={1} title="When" question="What starts it?">
        <EntryChoice label="Trigger" entries={TRIGGER_OPTIONS} initial="priceMove" />
        <PickedFields
          title="Price move"
          summary="When a stock rises or falls a percentage from its close, its high or another reference."
        >
          <ChoiceField label="Stock" options={STOCK_OPTIONS} value={stock} onChange={setStock} />
          <ChoiceField label="From" options={REFERENCE_OPTIONS} value={reference} onChange={setReference} />
          <NumberField label="Falls by" value={fall} onChange={setFall} min={1} max={50} step={1} unit="percent" />
        </PickedFields>
      </EditorSection>
      <StepThread />
      <EditorSection
        step={2}
        title="Only if"
        question="Anything that must be true?"
        aside={<span className="text-label-sm font-medium text-g-500">Optional</span>}
      >
        {checks > 0 ?
          (
            <CheckRow
              icon="sun"
              title="Market open"
              said="While the market is open"
              label="condition 1"
              onRemove={() => setChecks(checks - 1)}
            />
          ) :
          null}
        {checks > 1 ?
          (
            <CheckRow
              icon="refresh"
              title="Prices fresh"
              said="While prices are fresh"
              label="condition 2"
              onRemove={() => setChecks(checks - 1)}
            />
          ) :
          null}
        <div className={checks > 0 ? "border-t border-g-100 pt-4" : undefined}>
          <Button
            variant="secondary"
            size="sm"
            className="justify-self-start"
            disabled={checks > 1}
            onClick={() => setChecks(checks + 1)}
          >
            <Icon name="plus" size={14} />Add a check
          </Button>
        </div>
      </EditorSection>
      <StepThread />
      <EditorSection step={3} title="Then" question="What should it do?" problem={problem}>
        <EntryChoice label="Action" entries={ACTION_OPTIONS} initial="buy" />
        <PickedFields title="Buy" summary="Buys a dollar amount, split across the stocks you pick.">
          <NumberField
            label="Amount"
            value={amount}
            onChange={setAmount}
            min={0}
            max={1000}
            step={10}
            unit="dollars"
            problem={amount > 100 ? `$${amount} is over Nimbus's largest trade of $100.` : undefined}
          />
        </PickedFields>
      </EditorSection>
      <div className="h-3.5" />
      <SettingsSection>
        <div className="grid gap-4">
          <ChoiceField
            label="Wait between runs"
            help="Your plan waits at least 60 min between runs."
            options={COOLDOWNS.filter((option) => option.value >= 60)}
            value={wait}
            onChange={setWait}
          />
          <ToggleField label="Stop after a number of runs" checked={stopAfter} onChange={setStopAfter} />
          {stopAfter ?
            <NumberField label="Runs" value={runs} onChange={setRuns} min={1} max={50} step={1} unit="count" /> :
            null}
        </div>
      </SettingsSection>
    </div>
  )
}

/** The editor in one column, as a sheet holds it: the sentence, the steps, what stops it, then Save. */
export function AutomationEditor({ reading, saveLabel = "Save automation", onSaved }: {
  readonly reading: Reading
  readonly saveLabel?: string
  readonly onSaved?: () => void
}) {
  return (
    <div className="grid gap-4">
      <EditorSummary whoTrades="Nimbus" />
      <AutomationForm problem={reading === "problems"} />
      <SaveProblems reading={reading} />
      <SaveBar reading={reading} saveLabel={saveLabel} {...(onSaved ? { onSaved } : {})} />
    </div>
  )
}
