import { Button } from "@bluechip/ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Form
} from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { InputGroup, InputGroupInput, InputGroupText } from "@bluechip/ui/components/input-group"
import { Label } from "@bluechip/ui/components/label"
import { RadioGroup, RadioGroupItem } from "@bluechip/ui/components/radio-group"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"

export function FieldSection() {
  const [saved, setSaved] = useState<string | null>(null)
  const [round, setRound] = useState(0)

  return (
    <KitSection
      name="Field and label"
      purpose="A label, its control, a line under it and the error, as one unit checked when you submit and again as you fix it. Not used in the web app yet: its forms lay out their own labels."
      source="@bluechip/ui/components/field"
      usedIn={[]}
    >
      <InContext frame="sheet">
        <Form
          key={round}
          onFormSubmit={(values) => setSaved(String(values["name"] ?? "").trim())}
          onReset={() => {
            setSaved(null)
            setRound((value) => value + 1)
          }}
        >
          <FieldGroup>
            <Field name="name" validate={(value) => String(value ?? "").trim() === "" ? "Give it a name." : null}>
              <FieldLabel required>Name</FieldLabel>
              <Input placeholder="e.g. Weekly Apple" maxLength={32} />
              <FieldDescription>Only you see this.</FieldDescription>
              <FieldError />
            </Field>
            <Field
              name="amount"
              validate={(value) => {
                const amount = Number(String(value ?? "").replace(/[$,\s]/g, ""))
                return Number.isNaN(amount) || amount < 1 ? "The smallest buy is $1." : null
              }}
            >
              <FieldLabel required>Buy each time</FieldLabel>
              <InputGroup>
                <InputGroupText>$</InputGroupText>
                <InputGroupInput inputMode="decimal" placeholder="50" className="tabular-nums" />
              </InputGroup>
              <FieldError />
            </Field>
            <Field name="day">
              <FieldSet
                render={<RadioGroup defaultValue="Fri" />}
                className="flex flex-wrap items-center gap-x-5 gap-y-2.5"
              >
                <FieldLegend className="basis-full">On</FieldLegend>
                {["Mon", "Wed", "Fri"].map((day) => (
                  <Label key={day} className="font-[550]">
                    <RadioGroupItem value={day} />
                    {day}
                  </Label>
                ))}
              </FieldSet>
            </Field>
          </FieldGroup>
          {saved === null ? null : (
            <output className="flex items-center gap-1.5 text-label-sm text-gain">
              <Icon name="check-circle" size={14} />
              {saved} is saved as a draft.
            </output>
          )}
          <div className="flex justify-end gap-2 border-t border-g-100 pt-4">
            <Button type="reset" variant="ghost">Start over</Button>
            <Button type="submit">Save draft</Button>
          </div>
        </Form>
      </InContext>
      <UsageNote
        when="A form of several fields checked together. Submit with a field empty to see its error; it clears as you fix it."
        props={[
          [
            "Field name, validate",
            "The value's key in the form, and a function returning the problem in words or null."
          ],
          ["FieldLabel required", "Adds the red mark."],
          ["FieldDescription, FieldError", "The line under the control; the error replaces it."],
          ["FieldSet, FieldLegend", "A group of radios or checkboxes under one name."]
        ]}
        copy={["Errors are a sentence that says what to do: “The smallest buy is $1.”"]}
      />
    </KitSection>
  )
}
