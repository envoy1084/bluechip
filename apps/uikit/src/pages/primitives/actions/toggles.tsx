import { Toggle } from "@bluechip/ui/components/toggle"
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const DAYS = [["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"], ["Fri", "Friday"], [
  "Sat",
  "Saturday"
], ["Sun", "Sunday"]] as const

export function ToggleSection() {
  const [custom, setCustom] = useState(false)

  return (
    <KitSection
      name="Toggle"
      purpose="A button that stays pressed: a mode you switch into and out of, like typing a custom amount instead of the slider."
      source="@bluechip/ui/components/toggle"
      usedIn={["shared fields"]}
    >
      <InContext frame="sheet">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13.5px] font-medium text-g-700">Largest trade</span>
          <Toggle
            variant="outline"
            size="sm"
            aria-label="Custom amount"
            pressed={custom}
            onPressedChange={setCustom}
            className="h-8 min-w-8 px-0"
          >
            <Icon name="keyboard" size={15} />
          </Toggle>
        </div>
        <p className="mt-2 text-label-sm text-g-500">
          {custom ? "Type any amount up to your trade size." : "Drag the slider, or press the keyboard to type it."}
        </p>
      </InContext>
      <StateSwitch
        states={[
          { label: "Off", render: () => <ToggleStates pressed={false} /> },
          { label: "On", render: () => <ToggleStates pressed /> },
          { label: "Disabled", render: () => <ToggleStates pressed={false} disabled /> }
        ]}
      />
      <UsageNote
        when="A mode on one control. A setting that saves is a Switch; one choice of several is a toggle group."
        props={[
          ["variant", "default (fills when pressed) or outline (an edge at rest, as the web app's fields use it)."],
          ["size", "sm, md (default), lg."],
          ["pressed / onPressedChange", "Controlled state; defaultPressed when nothing else reads it."]
        ]}
        copy={["An icon-only toggle carries an aria-label and a tooltip that names the mode (“Custom amount”)."]}
      />
    </KitSection>
  )
}

function ToggleStates({ pressed, disabled = false }: { readonly pressed: boolean; readonly disabled?: boolean }) {
  return (
    <InContext className="flex flex-wrap items-center gap-3">
      <Toggle pressed={pressed} disabled={disabled}>
        <Icon name="eye-off" size={16} />Hide balances
      </Toggle>
      <Toggle variant="outline" size="sm" pressed={pressed} disabled={disabled} aria-label="Custom amount">
        <Icon name="keyboard" size={15} />
      </Toggle>
    </InContext>
  )
}

export function ToggleGroupSection() {
  const [days, setDays] = useState<ReadonlyArray<string>>(["Mon", "Thu"])

  return (
    <KitSection
      name="Toggle group"
      purpose="Picks one, or several, of a short set in place. Arrow keys move between the options."
      source="@bluechip/ui/components/toggle-group"
      usedIn={["automations", "shared fields"]}
    >
      <InContext frame="sheet">
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-medium text-g-700">Repeat</span>
            <ToggleGroup size="sm" aria-label="Repeat" defaultValue={["Weekly"]} className="flex-wrap">
              {["Daily", "Weekly", "Monthly"].map((repeat) => (
                <ToggleGroupItem key={repeat} value={repeat}>{repeat}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[13.5px] font-medium text-g-700">On these days</span>
            <ToggleGroup
              multiple
              variant="outline"
              size="sm"
              aria-label="On these days"
              value={[...days]}
              onValueChange={setDays}
              className="grid grid-cols-7 gap-1 sm:flex sm:flex-wrap sm:gap-1.5"
            >
              {DAYS.map(([day, name]) => (
                <ToggleGroupItem key={day} value={day} aria-label={name} className="min-w-0 bg-white px-0 sm:w-[46px]">
                  {day}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {days.length === 0 ?
              <p className="text-label-sm font-medium text-loss">Pick at least one day.</p> :
              null}
          </div>
        </div>
      </InContext>
      <StateSwitch
        states={[
          {
            label: "One of a set",
            render: () => (
              <InContext>
                <ToggleGroup size="sm" aria-label="Time range" defaultValue={["1M"]}>
                  {["1D", "1W", "1M", "3M", "1Y", "All"].map((range) => (
                    <ToggleGroupItem key={range} value={range}>{range}</ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </InContext>
            )
          },
          {
            label: "Several",
            render: () => (
              <InContext>
                <ToggleGroup multiple variant="outline" size="sm" aria-label="Days" defaultValue={["Mon", "Fri"]}>
                  {DAYS.map(([day]) => <ToggleGroupItem key={day} value={day}>{day}</ToggleGroupItem>)}
                </ToggleGroup>
              </InContext>
            )
          },
          {
            label: "Disabled",
            render: () => (
              <InContext>
                <ToggleGroup size="sm" aria-label="Repeat" defaultValue={["Weekly"]} disabled>
                  {["Daily", "Weekly", "Monthly"].map((repeat) => (
                    <ToggleGroupItem key={repeat} value={repeat}>{repeat}</ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Two to seven short options seen at once: a field's choice, the weekdays of a schedule, a chart's range. Longer lists are a Select."
        props={[
          ["multiple", "Lets several be on (the weekdays); without it, one is."],
          ["value / onValueChange", "Always an array, even for one choice."],
          ["variant, size", "outline for days and chips, sm in forms."]
        ]}
        copy={["Options are one or two words (“Weekly”, “Mon”); a day's full name goes in its aria-label."]}
      />
    </KitSection>
  )
}
