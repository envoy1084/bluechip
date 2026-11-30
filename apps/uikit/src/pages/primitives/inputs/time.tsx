import { DatePicker } from "@bluechip/ui/components/date-picker"
import { TimePicker } from "@bluechip/ui/components/time-picker"
import { useId, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

export function DatePickerSection() {
  const id = useId()
  const [day, setDay] = useState("2026-12-31")

  return (
    <KitSection
      name="Date picker"
      purpose="A calendar day, said in words on its trigger and picked from a month. Days before the first allowed can't be picked."
      source="@bluechip/ui/components/date-picker"
      usedIn={["automations"]}
    >
      <InContext frame="sheet">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span id={id} className="text-[13.5px] font-medium text-g-700">Ends on</span>
          <DatePicker
            size="sm"
            aria-labelledby={id}
            value={day}
            min="2026-11-30"
            onValueChange={setDay}
            className="w-[190px]"
          />
        </div>
      </InContext>
      <UsageNote
        when="An automation's last day, a date range's ends. Arrow keys move a day or a week, Page Up and Down a month."
        props={[
          ["value / onValueChange", "The day as YYYY-MM-DD."],
          ["min", "The first day that can be picked (today, for an end date)."],
          ["size", "sm in forms, md on its own."]
        ]}
      />
    </KitSection>
  )
}

export function TimePickerSection() {
  const id = useId()
  const [time, setTime] = useState("10:00")

  return (
    <KitSection
      name="Time picker"
      purpose="A time of day, 24-hour: typed (930 reads as 09:30) or picked from hour and minute columns."
      source="@bluechip/ui/components/time-picker"
      usedIn={["shared fields"]}
    >
      <InContext frame="sheet">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={id} className="text-[13.5px] font-medium text-g-700">At</label>
          <TimePicker id={id} size="sm" value={time} onValueChange={setTime} className="w-full max-w-[160px]" />
        </div>
        <p className="mt-2 text-label-sm text-g-500">In your time zone, London.</p>
      </InContext>
      <StateSwitch
        states={[
          {
            label: "Fine",
            render: () => (
              <InContext frame="sheet">
                <TimePicker aria-label="At" size="sm" value="10:00" onValueChange={() => undefined} />
              </InContext>
            )
          },
          {
            label: "Problem",
            render: () => (
              <InContext frame="sheet" className="grid gap-1.5">
                <TimePicker aria-label="At" size="sm" invalid value="03:00" onValueChange={() => undefined} />
                <span className="text-label-sm font-medium text-loss">Pick a time while the market is open.</span>
              </InContext>
            )
          },
          {
            label: "Disabled",
            render: () => (
              <InContext frame="sheet">
                <TimePicker aria-label="At" size="sm" disabled value="10:00" onValueChange={() => undefined} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="When a schedule runs, quiet hours. Times are the viewer's own zone, and the field says which."
        props={[
          ["value / onValueChange", "HH:MM."],
          ["step", "Minutes between the column's choices (30 for quiet hours)."],
          ["invalid", "Red edge; the problem goes under it."]
        ]}
      />
    </KitSection>
  )
}
