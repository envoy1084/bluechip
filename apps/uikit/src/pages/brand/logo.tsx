import { KitPage } from "../../kit/Page.tsx"
import { AppIconSection, PartnerLogosSection } from "./logo/icons.tsx"
import { ClearSpaceSection, DoDontSection, LogoMarkSection, LogoSection } from "./logo/lockup.tsx"

export function LogoPage() {
  return (
    <KitPage
      title="Logo"
      intro="The rising chip and the lowercase wordmark."
    >
      <LogoSection />
      <LogoMarkSection />
      <ClearSpaceSection />
      <DoDontSection />
      <AppIconSection />
      <PartnerLogosSection />
    </KitPage>
  )
}
