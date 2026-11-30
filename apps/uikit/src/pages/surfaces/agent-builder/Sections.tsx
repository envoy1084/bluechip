// The agent builder's sections: a starting point's card, a rule's row and its fields, the target mix, the review and
// how the lock ends.
import { AllocationEditor, type AllocationTarget } from "@bluechip/ui/bluechip/allocation-editor"
import { PolicyGroup } from "@bluechip/ui/bluechip/policy-row"
import { PresetPicker } from "@bluechip/ui/bluechip/preset-picker"
import { CheckListField } from "@bluechip/ui/components/fields/check-list-field"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { NumberField } from "@bluechip/ui/components/fields/number-field"
import { RadioGroup } from "@bluechip/ui/components/radio-group"
import type { LimitPresetName } from "@bluechip/ui/lib/agent-limits"
import { AerodromeLogo, KyberSwapLogo, ZeroExLogo } from "@bluechip/ui/logos/venues"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { TargetMix } from "../agents/TargetMix.tsx"
import { DIRECTIONS, FINE_TUNING, LIMIT_POLICIES, ORIGINS, VENUES } from "./examples.ts"
import { type Landing, LockStep } from "./LockOutcome.tsx"
import { Facts, TemplateAutomations, WorstCase } from "./Review.tsx"
import { RuleRow } from "./RuleRow.tsx"
import { StockField } from "./StockField.tsx"
import { TemplateCard } from "./TemplateCard.tsx"

const VENUE_LOGOS = {
  single: <AerodromeLogo />,
  paths: <AerodromeLogo />,
  kyber: <KyberSwapLogo />,
  zeroEx: <ZeroExLogo />
} as const

export function TemplateCardSection() {
  const [picked, setPicked] = useState("stockPicker")

  return (
    <KitSection
      name="Template card"
      purpose="A starting point for a new agent."
      source="@bluechip/ui/components/radio-group"
      usedIn={["agents"]}
    >
      <InContext className="@container">
        <RadioGroup
          aria-label="Agent templates"
          value={picked}
          onValueChange={(value) => setPicked(String(value))}
          className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2"
        >
          {ORIGINS.map((origin) => <TemplateCard key={origin.value} origin={origin} />)}
        </RadioGroup>
      </InContext>
    </KitSection>
  )
}

const policy = (id: string) => [...LIMIT_POLICIES, ...FINE_TUNING].find((each) => each.id === id)!

export function PolicyRowSection() {
  return (
    <KitSection
      name="Policy row"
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
                <PolicyGroup title="Its limits">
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
                <PolicyGroup title="Its limits">
                  <RuleRow policy={policy("stockCap")} marked={false} />
                  <RuleRow policy={policy("cashReserve")} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Problem",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
                  <RuleRow
                    policy={policy("tradeSize")}
                    marked={false}
                    problem="Can't be more than the daily budget ($250)."
                  />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Marked on edit",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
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
          ["control", "A lock for every agent's rules, a switch for optional ones."],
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
  const [askAbove, setAskAbove] = useState(300)
  const [venues, setVenues] = useState<ReadonlyArray<(typeof VENUES)[number]["value"]>>(["single", "paths"])

  return (
    <InContext className="grid max-w-[560px] gap-5">
      <StockField initial={["NVDA", "AAPL", "MSFT"]} />
      <ChoiceField
        label="Direction"
        options={DIRECTIONS}
        value={direction}
        onChange={setDirection}
        help={DIRECTIONS.find((option) => option.value === direction)?.help}
      />
      <PresetPicker
        value={preset}
        onValueChange={(next) => {
          setPreset(next.name)
          setBudget(next.limits.dailySpend)
        }}
      />
      <NumberField
        label="Daily budget"
        help="The most it spends on buys in a day."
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
        label="Ask you above"
        value={askAbove}
        onChange={setAskAbove}
        min={0}
        max={1000}
        step={10}
        unit="dollars"
        problem={askAbove > budget ? `Can't be more than the daily budget ($${budget}).` : undefined}
      />
      <CheckListField
        label="Where it trades"
        value={venues}
        options={VENUES.map((venue) => ({
          ...venue,
          icon: VENUE_LOGOS[venue.value],
          note: venue.value === "kyber" && !venues.includes("kyber") ?
            "Adds fair price, weekly slippage and trade size too." :
            undefined,
          disabled: venues.length === 1 && venues.includes(venue.value)
        }))}
        onChange={(venue, checked) =>
          setVenues((current) => checked ? [...current, venue] : current.filter((each) => each !== venue))}
      />
    </InContext>
  )
}

export function PolicyFieldsSection() {
  return (
    <KitSection
      name="Policy fields"
      purpose="Stocks, a choice, a preset, amounts and venues."
      source="@bluechip/ui/components/fields"
      usedIn={["agents", "automations"]}
    >
      <FieldsDemo />
      <UsageNote
        when="Props"
        props={[
          ["NumberField unit", "dollars, percent, count or ether."],
          ["CheckListField", "Several of a few choices, each with its mark and what picking it adds."],
          ["ceiling", "Above the slider's max: Custom amount types it."],
          ["problem", "Shown under the field, never behind the (i)."]
        ]}
        copy={["Labels are the catalog's: “Daily budget”, “Ask you above”."]}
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
  const names: Readonly<Record<string, string>> = { NVDA: "Nvidia", AAPL: "Apple", TSLA: "Tesla" }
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
            ...parts.map((part) => ({
              id: part.symbol,
              label: names[part.symbol] ?? part.symbol,
              percent: part.target
            })),
            { id: "cash", label: "Cash", percent: Math.max(0, 100 - stocks) }
          ]}
        />
      </InContext>
      <UsageNote
        when="Props"
        props={[["cap", "Max in one stock, in percent."], ["reserve", "The cash reserve, in percent."], [
          "parts",
          "AllocationBar: each stock's share, cash in grey."
        ]]}
      />
    </KitSection>
  )
}

export function ReviewSection() {
  return (
    <KitSection
      name="Review"
      purpose="The worst it could do, before Face ID."
      source="@bluechip/ui/bluechip/worst-case-card"
      usedIn={["agents"]}
    >
      <InContext className="@container">
        <div className="grid items-start gap-4 @3xl:grid-cols-2">
          <TemplateAutomations />
          <div className="grid gap-3">
            <WorstCase />
            <Facts />
          </div>
        </div>
      </InContext>
      <UsageNote when="Copy" copy={["Say it can never move money out."]} />
    </KitSection>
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
        states={(["landed", "landedNoCash", "sending", "failed"] as const).map((landing) => ({
          label: { landed: "Live", landedNoCash: "Live, no cash", sending: "Locking", failed: "Didn't land" }[landing],
          render: () => <LockDemo initial={landing} />
        }))}
      />
      <UsageNote when="Copy" copy={["Without cash, Add cash comes first."]} />
    </KitSection>
  )
}
