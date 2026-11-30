import { KitPage } from "../../kit/Page.tsx"
import { CheckboxSection, SliderSection } from "./inputs/checks.tsx"
import { RadioGroupSection, SwitchSection } from "./inputs/choices.tsx"
import { FieldSection } from "./inputs/field.tsx"
import { ComboboxSection, SelectSection } from "./inputs/pickers.tsx"
import { InputGroupSection, InputOTPSection, InputSection, MoneyInputSection, TextareaSection } from "./inputs/text.tsx"
import { DatePickerSection, TimePickerSection } from "./inputs/time.tsx"

export function InputsPage() {
  return (
    <KitPage
      title="Inputs"
      intro="Everything you type, pick or flip. Every control has a label you can see or hear, and every problem is said under it in a sentence."
    >
      <InputSection />
      <InputGroupSection />
      <MoneyInputSection />
      <SelectSection />
      <ComboboxSection />
      <SwitchSection />
      <RadioGroupSection />
      <CheckboxSection />
      <SliderSection />
      <DatePickerSection />
      <TimePickerSection />
      <TextareaSection />
      <InputOTPSection />
      <FieldSection />
    </KitPage>
  )
}
