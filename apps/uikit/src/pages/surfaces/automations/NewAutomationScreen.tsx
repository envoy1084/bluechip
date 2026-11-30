// A new automation (`features/automations/screens/NewAutomationScreen.tsx`, `components/editor/AutomationEditor.tsx`,
// `AutomationForm.tsx`): ideas to start from, its three steps and its settings, and beside them on a page (above them
// in a sheet) the sentence it will do, its name and who trades, then Save.
import { Button } from "@bluechip/ui/components/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { ChoiceField, NumberField } from "../agent-builder/fields.tsx"
import { AppScreen, LoadProblem } from "../agents/frame.tsx"
import { EditorSummary, type Reading, SaveBar, SaveProblems } from "./EditorSave.tsx"
import {
  CheckRow,
  EditorSection,
  EntryChoice,
  type EntryOption,
  PickedFields,
  SettingsSection,
  StarterPicker,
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

const TRADERS = [{ value: "you", label: "You, with Face ID" }, { value: "agt_nimbus", label: "Nimbus" }, {
  value: "agt_keel",
  label: "Keel"
}]

function WhoTrades() {
  const [trader, setTrader] = useState("agt_nimbus")
  return (
    <Select items={TRADERS} value={trader} onValueChange={(value) => value !== null && setTrader(value)}>
      <SelectTrigger size="sm" aria-label="Trades through" className="max-w-[240px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TRADERS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

const STOCK_OPTIONS = [
  { value: "NVDA", label: "Nvidia", help: "The stock it watches." },
  { value: "AAPL", label: "Apple", help: "The stock it watches." },
  { value: "AMD", label: "AMD", help: "The stock it watches." }
] as const

const REFERENCE_OPTIONS = [
  { value: "high", label: "Its high", help: "The highest it closed in the last 30 days." },
  { value: "close", label: "Yesterday's close", help: "Where it closed on the last trading day." }
] as const

/** The three steps and the settings, threaded from one to the next. */
export function AutomationForm({ problem = false }: { readonly problem?: boolean }) {
  return (
    <div className="grid min-w-0">
      <EditorSection step={1} title="When" question="What starts it?">
        <EntryChoice label="Trigger" entries={TRIGGER_OPTIONS} initial="priceMove" />
        <PickedFields
          title="Price move"
          summary="When a stock rises or falls a percentage from its close, its high or another reference."
        >
          <ChoiceField label="Stock" options={STOCK_OPTIONS} initial="NVDA" />
          <ChoiceField label="From" options={REFERENCE_OPTIONS} initial="high" />
          <NumberField label="Falls by" initial={10} max={50} step={1} unit="percent" />
        </PickedFields>
      </EditorSection>
      <StepThread />
      <EditorSection
        step={2}
        title="Only if"
        question="Anything that must be true?"
        aside={<span className="text-label-sm font-medium text-g-500">Optional</span>}
      >
        <CheckRow icon="sun" title="Market open" said="While the market is open" label="condition 1" />
        <div className="border-t border-g-100 pt-4">
          <Button variant="secondary" size="sm" className="justify-self-start">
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
            initial={problem ? 300 : 100}
            max={1000}
            step={10}
            unit="dollars"
            {...(problem ? { problem: "$300 is over Nimbus's largest trade of $100." } : {})}
          />
        </PickedFields>
      </EditorSection>
      <div className="h-3.5" />
      <SettingsSection>
        <div className="grid gap-4">
          <NumberField label="Wait between runs, in hours" initial={24} max={168} step={1} unit="count" />
          <NumberField label="Runs at most" initial={5} max={50} step={1} unit="count" />
        </div>
      </SettingsSection>
    </div>
  )
}

/** The editor at a reading: on a page, the form beside a sticky column with the sentence and Save; in a sheet, one column. */
export function AutomationEditor({ reading, compact = false, saveLabel = "Save automation" }: {
  readonly reading: Reading
  readonly compact?: boolean
  readonly saveLabel?: string
}) {
  const summary = <EditorSummary whoTrades={compact ? "Nimbus" : <WhoTrades />} />
  const form = <AutomationForm problem={reading === "problems"} />
  const footer = <Button variant="ghost" size="lg">Cancel</Button>

  if (compact) {
    return (
      <div className="grid gap-4">
        {summary}
        {form}
        <SaveProblems reading={reading} />
        <SaveBar reading={reading} saveLabel={saveLabel} stacked={false} />
      </div>
    )
  }

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 gap-3 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1">
        {summary}
        <SaveProblems reading={reading} />
        <SaveBar reading={reading} saveLabel={saveLabel} footer={footer} />
      </div>
      <div className="grid min-w-0 gap-[18px] lg:col-start-1 lg:row-start-1">
        <StarterPicker />
        {form}
      </div>
    </div>
  )
}

export type NewState = Reading | "loading" | "error"

/** The new automation page in one of its states. */
export function NewAutomationScreen({ state, phone = false }: { readonly state: NewState; readonly phone?: boolean }) {
  return (
    <AppScreen
      title="New automation"
      {...(state === "loading" || state === "error" ? {} : { sub: "Automations / New" })}
      width="wide"
      phone={phone}
    >
      {state === "loading" ?
        (
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-8 w-72" />
            <SkeletonBlock className="h-64 w-full" />
          </div>
        ) :
        state === "error" ?
        <LoadProblem what="your agents and stocks" /> :
        <AutomationEditor reading={state} compact={phone} />}
    </AppScreen>
  )
}
