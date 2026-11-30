import { Label } from "@bluechip/ui/components/label"
import {
  RadioCard,
  RadioCardContent,
  RadioCardIcon,
  RadioGroup,
  RadioGroupItem
} from "@bluechip/ui/components/radio-group"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { type ReactNode, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
function SettingRow(
  { title, description, children }: {
    readonly title: string
    readonly description: string
    readonly children: ReactNode
  }
) {
  return (
    <div className="flex items-center justify-between gap-5 py-3.5">
      <span className="grid gap-0.5">
        <span className="text-body-sm font-[550]">{title}</span>
        <span className="text-label-sm text-g-500">{description}</span>
      </span>
      {children}
    </div>
  )
}

export function SwitchSection() {
  return (
    <KitSection
      name="Switch"
      purpose="Turns a setting on or off the moment you flip it, with no Save button."
      source="@bluechip/ui/components/switch"
      usedIn={["notifications", "agents", "automations", "assistant"]}
    >
      <InContext frame="card">
        <div className="grid divide-y divide-g-100 rounded-lg bg-white px-4 shadow-e1">
          <SettingRow title="This device" description="Push is on for this browser.">
            <Switch defaultChecked aria-label="Push on this device" />
          </SettingRow>
          <SettingRow title="Quiet hours" description="Off: everything goes out when it happens.">
            <Switch aria-label="Quiet hours" />
          </SettingRow>
        </div>
      </InContext>
      <StateSwitch
        states={[
          { label: "Off", render: () => <SwitchState /> },
          { label: "On", render: () => <SwitchState checked /> },
          { label: "Saving", render: () => <SwitchState checked disabled /> },
          { label: "Small", render: () => <SwitchState checked size="sm" /> }
        ]}
      />
      <UsageNote
        when="A setting that applies as soon as it flips: a channel for a notification, a rule of an agent's draft. Choices kept for a Save button are checkboxes."
        props={[
          ["checked / onCheckedChange", "Controlled; disable it while the change saves."],
          ["size", "sm in dense tables (the notification channels), md by default."]
        ]}
        copy={[
          "The row's title is the setting; its line says what on means (“Off: everything goes out when it happens.”).",
          "A failed save says so in that line: “That didn't work. Nothing changed, so try again.”"
        ]}
      />
    </KitSection>
  )
}

function SwitchState(
  { checked = false, disabled = false, size }: {
    readonly checked?: boolean
    readonly disabled?: boolean
    readonly size?: "sm" | "md"
  }
) {
  return (
    <InContext frame="sheet">
      <SettingRow title="Trade filled" description="When a trade of yours or an agent's fills.">
        <Switch checked={checked} disabled={disabled} size={size} aria-label="Trade filled: Push" />
      </SettingRow>
    </InContext>
  )
}

export function RadioGroupSection() {
  const [answer, setAnswer] = useState<string | null>(null)

  return (
    <KitSection
      name="Radio group"
      purpose="Exactly one of a few. Radio cards give each choice room for a line; arrow keys move and pick."
      source="@bluechip/ui/components/radio-group"
      usedIn={["auth", "agents", "automations"]}
    >
      <InContext frame="phone">
        <div className="grid gap-3.5 p-2">
          <b className="text-title-3 font-semibold">Are you a US citizen or resident?</b>
          <RadioGroup
            aria-label="Where you live"
            value={answer}
            onValueChange={(value) => setAnswer(String(value))}
            className="gap-2.5"
          >
            <RadioCard value="outsideUs" className="items-center">
              <RadioCardIcon>
                <Icon name="globe" size={18} />
              </RadioCardIcon>
              <RadioCardContent>
                <strong>Outside the United States</strong>I'm neither a US citizen nor a US resident
              </RadioCardContent>
            </RadioCard>
            <RadioCard value="us" className="items-center">
              <RadioCardIcon>
                <Icon name="flag" size={18} />
              </RadioCardIcon>
              <RadioCardContent>
                <strong>In the United States</strong>I live in the US, or I'm a US citizen anywhere
              </RadioCardContent>
            </RadioCard>
          </RadioGroup>
        </div>
      </InContext>
      <StateSwitch
        states={[
          { label: "Cards", render: () => <InContext frame="sheet">{triggerChoice("cards")}</InContext> },
          { label: "Dots", render: () => <InContext frame="sheet">{triggerChoice("dots")}</InContext> },
          { label: "Disabled", render: () => <InContext frame="sheet">{triggerChoice("dots", true)}</InContext> }
        ]}
      />
      <UsageNote
        when="Two to five choices that need a word each, seen together: where you live, a template, an automation's trigger. More, or short ones, are a Select or a toggle group."
        props={[
          ["RadioCard, RadioCardIcon, RadioCardContent", "A choice as a card, a bold first line, then a sentence."],
          ["RadioGroupItem", "The plain dot, inside a Label."],
          ["orientation", "vertical (default) or horizontal."]
        ]}
        copy={["Each choice says what it means for you, not what it's called inside bluechip."]}
      />
    </KitSection>
  )
}

const TRIGGERS = [
  ["schedule", "On a schedule", "On the days and at the time you pick."],
  ["priceLevel", "Price crosses a level", "When a stock goes above or below a price you pick."],
  ["news", "News", "When there is a story about stocks or a topic you pick."]
] as const

function triggerChoice(look: "cards" | "dots", disabled = false) {
  return (
    <RadioGroup aria-label="When it runs" defaultValue="schedule" disabled={disabled} className="gap-2.5">
      {TRIGGERS.map(([value, title, description]) =>
        look === "cards" ?
          (
            <RadioCard key={value} value={value}>
              <RadioCardContent>
                <strong>{title}</strong>
                {description}
              </RadioCardContent>
            </RadioCard>
          ) :
          (
            <Label key={value} className="items-start">
              <RadioGroupItem value={value} className="mt-px" />
              <span className="grid gap-0.5">
                {title}
                <span className="text-label-sm font-normal text-g-500">{description}</span>
              </span>
            </Label>
          )
      )}
    </RadioGroup>
  )
}
