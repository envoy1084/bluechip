import { KitPage } from "../../kit/Page.tsx"
import { HoverCardSection, PopoverSection, TooltipSection } from "./overlays/anchored.tsx"
import { CommandSection, ToastSection } from "./overlays/command.tsx"
import { ContextMenuSection, DropdownMenuSection, MenubarSection } from "./overlays/menus.tsx"
import { AlertDialogSection, DialogSection, DrawerSection, SheetSection } from "./overlays/modals.tsx"

export function OverlaysPage() {
  return (
    <KitPage
      title="Overlays"
      intro="What opens over the page."
    >
      <DialogSection />
      <AlertDialogSection />
      <SheetSection />
      <DrawerSection />
      <PopoverSection />
      <TooltipSection />
      <HoverCardSection />
      <DropdownMenuSection />
      <ContextMenuSection />
      <MenubarSection />
      <CommandSection />
      <ToastSection />
    </KitPage>
  )
}
