import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from "@bluechip/ui/components/context-menu"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@bluechip/ui/components/dropdown-menu"
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger
} from "@bluechip/ui/components/menubar"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const CHECKS: ReadonlyArray<readonly [group: string, icon: IconName, title: string, summary: string]> = [
  ["Market", "clock", "Market is open", "Only while the market trades."],
  ["Market", "stocks", "Price is above", "Only while a stock is above a price you pick."],
  ["Your money", "cash", "Cash is over", "Only while you have more cash than an amount."]
]

export function DropdownMenuSection() {
  const [picked, setPicked] = useState("Market is open")
  const [pinned, setPinned] = useState(false)

  return (
    <KitSection
      name="Dropdown menu"
      purpose="Actions or choices behind a button: a chat's More menu, the conditions an automation can check."
      source="@bluechip/ui/components/dropdown-menu"
      usedIn={["assistant", "automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Actions",
            render: () => (
              <InContext frame="sheet" className="flex items-center justify-between gap-3">
                <span className="text-body-sm">Buy Nvidia on Fridays</span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon-sm" aria-label="More for Buy Nvidia on Fridays" />}
                  >
                    <Icon name="more" size={16} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem>
                      <Icon name="edit" />Rename
                    </DropdownMenuItem>
                    <DropdownMenuCheckboxItem checked={pinned} onCheckedChange={setPinned}>
                      Pinned
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">
                      <Icon name="trash" />Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </InContext>
            )
          },
          {
            label: "Choices with lines",
            render: () => (
              <InContext frame="sheet">
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="secondary" size="sm" />}>
                    {picked}
                    <Icon name="chevron-down" size={14} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-[min(340px,calc(100vw-16px))] max-w-none">
                    {["Market", "Your money"].map((group, index) => (
                      <DropdownMenuGroup key={group}>
                        {index === 0 ? null : <DropdownMenuSeparator />}
                        <DropdownMenuLabel>{group}</DropdownMenuLabel>
                        {CHECKS.filter((check) => check[0] === group).map(([, icon, title, summary]) => (
                          <DropdownMenuItem
                            key={title}
                            className="items-start gap-2.5 py-2 whitespace-normal"
                            onClick={() => setPicked(title)}
                          >
                            <span className="mt-px grid size-7 shrink-0 place-items-center rounded-md bg-g-100 text-g-600">
                              <Icon name={icon} size={14} />
                            </span>
                            <span className="grid min-w-0 flex-1 gap-0.5">
                              <span className="font-medium text-ink">{title}</span>
                              <span className="text-label-sm leading-snug text-g-500">{summary}</span>
                            </span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Two or more actions on one thing that would crowd the row, or a pick where each choice needs its line."
        props={[
          ["DropdownMenuItem variant", "destructive for Delete, last and after a separator."],
          ["DropdownMenuGroup, DropdownMenuLabel", "Groups with a heading."],
          ["DropdownMenuCheckboxItem, DropdownMenuRadioGroup", "Settings kept in the menu."]
        ]}
        copy={[
          "One word or a short phrase per item, a verb first: Rename, Delete. A destructive item opens a confirm."
        ]}
      />
    </KitSection>
  )
}

export function ContextMenuSection() {
  return (
    <KitSection
      name="Context menu"
      purpose="Actions for the thing under the pointer, on right-click or a long press. Not used in the web app yet."
      source="@bluechip/ui/components/context-menu"
      usedIn={[]}
    >
      <InContext>
        <ContextMenu>
          <ContextMenuTrigger className="block w-full max-w-[420px] cursor-context-menu rounded-lg bg-white p-4 shadow-e2">
            <div className="flex items-center gap-3">
              <TickerChip symbol="NVDA" size="lg" />
              <div className="grid flex-1">
                <strong className="text-body-sm font-semibold">Nvidia</strong>
                <span className="text-label text-g-500">12.4 shares</span>
              </div>
              <b className="tabular-nums">{formatMoney(2249.61)}</b>
            </div>
            <p className="mt-3 border-t border-dashed border-g-200 pt-2.5 text-label-sm text-g-500">
              Right-click, or press and hold
            </p>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem>
              <Icon name="plus" />Buy more
            </ContextMenuItem>
            <ContextMenuItem>
              <Icon name="minus" />Sell
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem>
              <Icon name="copy" />Copy symbol
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </InContext>
      <UsageNote
        when="Shortcuts to actions that also have a visible way in. Never the only way to do something."
        props={[["ContextMenuTrigger", "The area that opens it."]]}
      />
    </KitSection>
  )
}

export function MenubarSection() {
  return (
    <KitSection
      name="Menubar"
      purpose="A row of menus, desktop-app style; Left and Right move across menus while one is open. Not used in the web app yet."
      source="@bluechip/ui/components/menubar"
      usedIn={[]}
    >
      <InContext className="flex justify-center">
        <Menubar aria-label="App">
          <MenubarMenu>
            <MenubarTrigger>Money</MenubarTrigger>
            <MenubarContent className="min-w-[220px]">
              <MenubarItem>
                <Icon name="plus" />Add cash
              </MenubarItem>
              <MenubarItem>
                <Icon name="upload" />Withdraw
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>
          <MenubarMenu>
            <MenubarTrigger>Agents</MenubarTrigger>
            <MenubarContent className="min-w-[220px]">
              <MenubarItem>
                <Icon name="plus" />New agent<MenubarShortcut>⌘N</MenubarShortcut>
              </MenubarItem>
              <MenubarSeparator />
              <MenubarItem variant="destructive">
                <Icon name="pause" />Pause all agents
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>
          <MenubarMenu>
            <MenubarTrigger>Help</MenubarTrigger>
            <MenubarContent className="min-w-[220px]">
              <MenubarItem>
                <Icon name="shield" />How limits work
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>
        </Menubar>
      </InContext>
      <UsageNote
        when="Only a desktop tool with many commands. The web app's navigation is the sidebar."
        props={[["MenubarMenu, MenubarTrigger, MenubarContent", "One menu of the row."]]}
      />
    </KitSection>
  )
}
