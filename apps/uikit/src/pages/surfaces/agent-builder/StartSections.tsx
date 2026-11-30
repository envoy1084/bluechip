// The agent builder's sections for its first steps: the flow's steps, a starting point's card and the presets.
import { FlowSteps } from "@bluechip/ui/bluechip/flow-steps"
import { PresetPicker } from "@bluechip/ui/bluechip/preset-picker"
import { Button } from "@bluechip/ui/components/button"
import { RadioGroup } from "@bluechip/ui/components/radio-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ORIGINS } from "./examples.ts"
import { NEW_AGENT_STEPS, TemplateCard } from "./TemplateStep.tsx"

export function FlowStepsSection() {
  const [at, setAt] = useState(1)
  return (
    <KitSection
      name="Flow steps"
      purpose="Where you are in making an agent: three steps on a thin bar, the current one named. Locking and its result end the flow without a step of their own."
      source="@bluechip/ui/bluechip/flow-steps"
      usedIn={["agents"]}
    >
      <InContext className="grid justify-items-start gap-4">
        <FlowSteps steps={NEW_AGENT_STEPS} current={at} className="w-full max-w-[360px]" />
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" disabled={at === 0} onClick={() => setAt(at - 1)}>
            <Icon name="arrow-left" size={14} />Back
          </Button>
          <Button size="sm" disabled={at === NEW_AGENT_STEPS.length - 1} onClick={() => setAt(at + 1)}>
            Continue<Icon name="arrow-right" size={14} />
          </Button>
        </div>
      </InContext>
      <UsageNote
        when="Under the new agent page's title, at most 360 px wide."
        props={[["steps", "Their names."], ["current", "The index of the step you're on."]]}
      />
    </KitSection>
  )
}

export function TemplateCardSection() {
  const [picked, setPicked] = useState("stockPicker")
  return (
    <KitSection
      name="Template card"
      purpose="A starting point as a radio card: its picture, its title and how it trades, and what it does. The built-ins, your saved templates (told apart by their stocks and budget), and from scratch."
      source="@bluechip/ui/components/radio-group"
      usedIn={["agents"]}
    >
      <InContext>
        <RadioGroup
          aria-label="Agent templates"
          value={picked}
          onValueChange={(value) => setPicked(String(value))}
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {ORIGINS.map((origin) => <TemplateCard key={origin.value} origin={origin} />)}
        </RadioGroup>
      </InContext>
      <UsageNote when="The first step of a new agent. Arrow keys move between them; a saved one can be deleted from the step's foot." />
    </KitSection>
  )
}

export function PresetPickerSection() {
  return (
    <KitSection
      name="Preset picker"
      purpose="Three starting points for an agent's limits, so nobody faces every field first. Picking one sets the budget and the limits; changing any after says Custom amounts."
      source="@bluechip/ui/bluechip/preset-picker"
      usedIn={["agents"]}
    >
      <StateSwitch
        states={[
          {
            label: "Picked",
            render: () => (
              <InContext>
                <PresetPicker defaultValue="balanced" />
              </InContext>
            )
          },
          {
            label: "Custom amounts",
            render: () => (
              <InContext className="grid gap-2">
                <PresetPicker value={null} />
                <p className="text-label-sm text-g-500">Custom amounts.</p>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Under “Its limits”, for an agent started from a template. Its amounts are the template's own."
        props={[["amounts", "What each preset drafts for this template."], [
          "value",
          "The preset the rules still follow, or null."
        ]]}
      />
    </KitSection>
  )
}
