import { KitPage } from "../../kit/Page.tsx"
import { ButtonGroupSection, ButtonSection } from "./actions/button.tsx"
import { ToggleGroupSection, ToggleSection } from "./actions/toggles.tsx"

export function ActionsPage() {
  return (
    <KitPage
      title="Actions"
      intro="Buttons and toggles."
    >
      <ButtonSection />
      <ButtonGroupSection />
      <ToggleSection />
      <ToggleGroupSection />
    </KitPage>
  )
}
