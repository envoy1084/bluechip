import { KitPage } from "../../kit/Page.tsx"
import { ButtonGroupSection, ButtonSection } from "./actions/button.tsx"
import { ToggleGroupSection, ToggleSection } from "./actions/toggles.tsx"

export function ActionsPage() {
  return (
    <KitPage
      title="Actions"
      intro="What you press: buttons for doing, toggles for choosing in place. Every screen has one primary action, and every button says what it does."
    >
      <ButtonSection />
      <ButtonGroupSection />
      <ToggleSection />
      <ToggleGroupSection />
    </KitPage>
  )
}
