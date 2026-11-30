// The agent builder's sections for its rules: a policy row, the fields its editors are made of, and the target mix.
import { AllocationEditor } from "@bluechip/ui/bluechip/allocation-editor"
import { PolicyGroup } from "@bluechip/ui/bluechip/policy-row"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { DIRECTIONS, FINE_TUNING, LIMIT_POLICIES } from "./examples.ts"
import { ChoiceField, NumberField, StockField } from "./fields.tsx"
import { RuleRow } from "./RulesForm.tsx"

export function PolicyRowSection() {
  const [tradeSize, stockCap, cashReserve] = LIMIT_POLICIES.filter((policy) =>
    ["tradeSize", "stockCap", "cashReserve"].includes(policy.id)
  )
  return (
    <KitSection
      name="Policy row"
      purpose="Each rule folds to one line that says what it does now; opening it shows its editor. Optional rules switch in place and open as they come on; every agent's own rules carry a lock. A problem keeps a row open and says what to fix."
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
                  <RuleRow policy={tradeSize!} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Optional, on",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
                  <RuleRow policy={stockCap!} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Optional, off",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
                  <RuleRow policy={cashReserve!} marked={false} />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Problem",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
                  <RuleRow policy={tradeSize!} marked={false} problem="Can't be more than the daily budget ($250)." />
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Marked on edit",
            render: () => (
              <InContext>
                <PolicyGroup title="Its limits">
                  {LIMIT_POLICIES.slice(1, 3).map((policy) => <RuleRow key={policy.id} policy={policy} marked />)}
                </PolicyGroup>
              </InContext>
            )
          },
          {
            label: "Fine-tuning",
            render: () => (
              <InContext>
                <PolicyGroup
                  title="Fine-tuning"
                  description="Price checks, slippage and trades a day. Most people leave these."
                >
                  {FINE_TUNING.map((policy) => <RuleRow key={policy.id} policy={policy} marked={false} />)}
                </PolicyGroup>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="In a PolicyGroup, one per rule, in the order the chain checks them. Its summary is the catalog's words for what it lets the agent do, or never."
        props={[["control", "A lock for every agent's rules, a switch for optional ones."], [
          "badge",
          "Tighter, looser, new or removed, on the edit page."
        ], ["problem", "Opens the row and replaces its summary."]]}
      />
    </KitSection>
  )
}

export function PolicyFieldsSection() {
  return (
    <KitSection
      name="Policy fields"
      purpose="What a rule's editor is made of: the stocks it may trade as toggles, one of a few choices said in words, and a number typed or dragged in the units people think in, its explanation behind an (i)."
      source="@bluechip/ui/components/slider + input-group + toggle-group"
      usedIn={["agents", "automations"]}
    >
      <InContext className="grid max-w-[560px] gap-5">
        <StockField initial={["NVDA", "AAPL", "MSFT"]} />
        <ChoiceField label="Direction" options={DIRECTIONS} initial="both" />
        <NumberField
          label="Daily budget"
          help="The most it can spend on buys in a day. Resets at 01:00, midnight UTC."
          initial={250}
          max={1000}
          step={10}
          unit="dollars"
        />
        <NumberField
          label="Ask you above"
          initial={300}
          max={1000}
          step={10}
          unit="dollars"
          problem="Can't be more than the daily budget ($250)."
        />
      </InContext>
      <UsageNote
        when="Inside a policy row's editor, and the automation editor's steps. A problem shows under its field, never behind the (i)."
        copy={["Labels are the catalog's: “Daily budget”, “Ask you above”, “Furthest from Chainlink's price”."]}
      />
    </KitSection>
  )
}

export function AllocationEditorSection() {
  return (
    <KitSection
      name="Allocation editor"
      purpose="A target mix over the stocks it trades, with cash for the rest: each stock's share, marked when it's over the cap, cash under the reserve, or a mix that doesn't add up."
      source="@bluechip/ui/bluechip/allocation-editor"
      usedIn={["agents"]}
    >
      <InContext className="max-w-[560px]">
        <AllocationEditor
          defaultValue={[{ symbol: "NVDA", target: 30 }, { symbol: "AAPL", target: 30 }, {
            symbol: "MSFT",
            target: 30
          }]}
          cap={30}
          reserve={10}
        />
      </InContext>
      <UsageNote
        when="The Target mix rule's editor, for a rebalancer. It starts again from the mix as it is whenever its stocks, the cap or the reserve change."
        props={[["cap", "Max in one stock, in percent."], ["reserve", "The cash reserve, in percent."]]}
      />
    </KitSection>
  )
}
