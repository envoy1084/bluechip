import { KitPage } from "../../kit/Page.tsx"
import { AccordionSection, CollapsibleSection, NavigationMenuSection } from "./navigation/disclosure.tsx"
import { SidebarSection } from "./navigation/sidebar.tsx"
import { BreadcrumbSection, PaginationSection, TabsSection } from "./navigation/tabs.tsx"

export function NavigationPage() {
  return (
    <KitPage
      title="Navigation"
      intro="How you move around the app."
    >
      <SidebarSection />
      <TabsSection />
      <AccordionSection />
      <CollapsibleSection />
      <BreadcrumbSection />
      <PaginationSection />
      <NavigationMenuSection />
    </KitPage>
  )
}
