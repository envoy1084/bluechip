// The agent builder's sections: a starting point's card, a rule's row and its fields, the target mix, the review and
// how the lock ends.
import { AllocationEditor, type AllocationTarget } from "@bluechip/ui/bluechip/allocation-editor"
import { PolicyGroup } from "@bluechip/ui/bluechip/policy-row"
import { PresetPicker } from "@bluechip/ui/bluechip/preset-picker"
import { CASH_SYMBOL } from "@bluechip/ui/bluechip/ticker-chip"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { NumberField } from "@bluechip/ui/components/fields/number-field"
import type { LimitPresetName } from "@bluechip/ui/lib/agent-limits"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { TargetMix } from "../agents/TargetMix.tsx"
import { DIRECTIONS, FINE_TUNING, LIMIT_POLICIES, VENUES, VENUES_HELP } from "./examples.ts"
import { type Landing, LockStep } from "./LockOutcome.tsx"
import { type Check, LockColumn, NameCard, TemplateAutomations } from "./Review.tsx"
import { RuleRow } from "./RuleRow.tsx"
import { StockField } from "./StockField.tsx"
import { type SavedState, TemplateStep } from "./TemplateStep.tsx"

export function TemplateCardSection() {
  return (
    <KitSection
      name="Template card"
      purpose="A starting point for a new agent: a built-in template, a saved one, or from scratch."
      source="@bluechip/ui/components/radio-group"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          { label: "With saved", render: () => <TemplateDemo saved="loaded" /> },
          { label: "Saved loading", render: () => <TemplateDemo saved="loading" /> },
          { label: "Saved couldn't load", render: () => <TemplateDemo saved="failed" /> },
          { label: "Delete fails", render: () => <TemplateDemo saved="loaded" deleteFails /> }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "A built-in's tag says which way it trades: “Buys and sells”, “Only buys”, “Only sells”.",
          "A saved one is told apart by its stocks and daily budget; pick it to delete it."
        ]}
      />
    </KitSection>
  )
}

function TemplateDemo({ saved, deleteFails }: { readonly saved: SavedState; readonly deleteFails?: boolean }) {
  return (
    <InContext frame="page">
      <TemplateStep saved={saved} deleteFails={deleteFails ?? false} />
    </InContext>
  )
}

const policy = (id: string) => [...LIMIT_POLICIES, ...FINE_TUNING].find((each) => each.id === id)!

export function RuleRowSection() {
  return (
    <KitSection
      name="Rule row"
      purpose="A rule folded to what it does; open it to change it."
      source="@bluechip/ui/bluechip/policy-row"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Every agent has it",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits" description="Checked onchain on every trade it makes.">
                  <RuleRow policy={policy("tradeSize")} marked={false} />
                  <RuleRow policy={policy("fairPrice")} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Optional",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits" description="Checked onchain on every trade it makes.">
                  <RuleRow policy={policy("stockCap")} marked={false} />
                  <RuleRow policy={policy("cashReserve")} marked={false} />
                  <RuleRow policy={policy("rebalance")} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Problem",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits" description="Checked onchain on every trade it makes.">
                  <RuleRow
                    policy={policy("tradeSize")}
                    marked={false}
                    problem="Can't be more than the most a day ($250)."
                  />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Marked on edit",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits" description="Checked onchain on every trade it makes.">
                  <RuleRow policy={policy("tradeSize")} marked />
                  <RuleRow policy={policy("stockCap")} marked />
                </PolicyGroup>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[
          [
            "control",
            "A lock for every agent's rules, a switch for optional ones; its title says what else it changes."
          ],
          ["badge", "Tighter, looser, new or removed, on the edit page."],
          ["problem", "Opens the row and replaces its summary."]
        ]}
      />
    </KitSection>
  )
}

/** The fields a rule's editor is made of, each holding its value. */
function FieldsDemo() {
  const [direction, setDirection] = useState<(typeof DIRECTIONS)[number]["value"]>("both")
  const [preset, setPreset] = useState<LimitPresetName | null>("balanced")
  const [budget, setBudget] = useState(250)
  const [atOnce, setAtOnce] = useState(300)
  const [venue, setVenue] = useState<(typeof VENUES)[number]["value"]>("bestPrice")

  return (
    <InContext className="grid max-w-[560px] gap-5">
      <StockField initial={["NVDA", "AAPL", "MSFT"]} />
      <ChoiceField
        label="What it does"
        options={DIRECTIONS}
        value={direction}
        onChange={setDirection}
        help={DIRECTIONS.find((option) => option.value === direction)?.help}
      />
      <div className="grid gap-2">
        <span className="text-label font-semibold text-g-800">Start from a preset</span>
        <PresetPicker
          value={preset}
          onValueChange={(next) => {
            setPreset(next.name)
            setBudget(next.limits.dailySpend)
          }}
        />
        {preset === null && <p className="text-label-sm text-g-500">Custom amounts.</p>}
      </div>
      <NumberField
        label="Most a day"
        help="The most it can spend on buys in a day. Resets at 01:00, midnight UTC."
        value={budget}
        onChange={(next) => {
          setBudget(next)
          setPreset(null)
        }}
        min={0}
        max={1000}
        ceiling={5000}
        step={10}
        unit="dollars"
      />
      <NumberField
        label="Most at once"
        help={`Up to $${atOnce} at once. Anything bigger asks you.`}
        value={atOnce}
        onChange={setAtOnce}
        min={0}
        max={1000}
        step={10}
        unit="dollars"
        problem={atOnce > budget ? `Can't be more than the most a day ($${budget}).` : undefined}
      />
      <ChoiceField label="Where it trades" options={VENUES} value={venue} onChange={setVenue} help={VENUES_HELP} />
    </InContext>
  )
}

export function RuleFieldsSection() {
  return (
    <KitSection
      name="Rule fields"
      purpose="Stocks, a choice, a preset, amounts and venues."
      source="@bluechip/ui/components/fields"
      usedIn={["agents", "automations"]}
    >
      <FieldsDemo />
      <UsageNote
        when="Props"
        props={[
          ["NumberField unit", "dollars, percent, count or ether."],
          ["ChoiceField", "One of a few choices, its help saying what the picked one means."],
          ["ceiling", "Above the slider's max: Custom amount types it."],
          ["problem", "Shown under the field, never behind the (i)."]
        ]}
        copy={["Labels are the catalog's: “Can trade”, “What it does”, “Most a day”, “Most at once”."]}
      />
    </KitSection>
  )
}

export function TargetMixSection() {
  const [parts, setParts] = useState<ReadonlyArray<AllocationTarget>>([
    { symbol: "NVDA", target: 30 },
    { symbol: "AAPL", target: 30 },
    { symbol: "TSLA", target: 30 }
  ])
  const stocks = parts.reduce((sum, part) => sum + part.target, 0)

  return (
    <KitSection
      name="Target mix"
      purpose="A rebalancer's mix, set and read back."
      source="@bluechip/ui/bluechip/allocation-editor"
      usedIn={["agents"]}
    >
      <InContext className="grid max-w-[560px] gap-4">
        <AllocationEditor
          defaultValue={parts}
          onValueChange={(next) => setParts(next)}
          cap={30}
          reserve={10}
        />
        <TargetMix
          parts={[
            ...parts.map((part) => ({ symbol: part.symbol, percent: part.target })),
            { symbol: CASH_SYMBOL, percent: Math.max(0, 100 - stocks) }
          ]}
        />
      </InContext>
      <UsageNote
        when="Props"
        props={[["cap", "Max in one stock, in percent."], ["reserve", "The cash reserve, in percent."], [
          "parts",
          "The mix read back: each stock's share and cash's."
        ]]}
      />
    </KitSection>
  )
}

export function ReviewSection() {
  return (
    <KitSection
      name="Review"
      purpose="Its name, its automations and the worst it could do, before Face ID."
      source="@bluechip/ui/bluechip/worst-case-card"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          { label: "Ready", render: () => <ReviewDemo check="passed" /> },
          { label: "Draft saved", render: () => <ReviewDemo check="passed" saved /> },
          { label: "Can't be locked yet", render: () => <ReviewDemo check="problems" /> },
          { label: "Couldn't check", render: () => <ReviewDemo check="failed" /> },
          { label: "Only sells", render: () => <ReviewDemo check="passed" onlySells /> }
        ]}
      />
      <UsageNote
        when="Copy"
        copy={[
          "Say it can never move money out of your account.",
          "An agent that only sells says it never buys, with no daily spend."
        ]}
      />
    </KitSection>
  )
}

function ReviewDemo(
  { check, saved = false, onlySells = false }: {
    readonly check: Check
    readonly saved?: boolean
    readonly onlySells?: boolean
  }
) {
  return (
    <InContext frame="page">
      <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3">
          <NameCard saved={saved} />
          <TemplateAutomations />
        </div>
        <LockColumn check={check} onlySells={onlySells} />
      </div>
    </InContext>
  )
}

/** The lock's end; Lock again goes through Base again and lands. */
function LockDemo({ initial }: { readonly initial: Landing }) {
  const [landing, setLanding] = useState(initial)

  const retry = () => {
    setLanding("sending")
    setTimeout(() => setLanding("landed"), 1800)
  }

  return (
    <InContext>
      <LockStep landing={landing} onRetry={retry} />
    </InContext>
  )
}

export function LockOutcomeSection() {
  return (
    <KitSection
      name="Lock outcome"
      purpose="After Face ID: live, or try again."
      source="@bluechip/ui/bluechip/outcome"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={(["landed", "landedNoCash", "sending", "failed", "removed"] as const).map((landing) => ({
          label: {
            landed: "Live",
            landedNoCash: "Live, no cash",
            sending: "Locking",
            failed: "Didn't land",
            removed: "Draft removed"
          }[landing],
          render: () => <LockDemo initial={landing} />
        }))}
      />
      <UsageNote when="Copy" copy={["Without cash, Add cash comes first."]} />
    </KitSection>
  )
}
