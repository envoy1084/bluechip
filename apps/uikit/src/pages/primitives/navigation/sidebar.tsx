import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Logo } from "@bluechip/ui/bluechip/logo"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger
} from "@bluechip/ui/components/sidebar"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { AGENTS } from "../examples.ts"

// The web app's main navigation, in its order.
const NAV: ReadonlyArray<readonly [label: string, icon: IconName]> = [
  ["Home", "home"],
  ["Chat", "chat"],
  ["Portfolio", "portfolio"],
  ["Stocks", "stocks"],
  ["Agents", "agents"],
  ["Automations", "zap"],
  ["Activity", "activity"],
  ["Approvals", "approvals"],
  ["Settings", "settings"]
]

export function SidebarSection() {
  const [current, setCurrent] = useState("Home")

  return (
    <KitSection
      name="Sidebar"
      purpose="The app's main navigation. Its trigger, its rail and ⌘B fold it to icons with tooltips; on phones it opens as a sheet."
      source="@bluechip/ui/components/sidebar"
      usedIn={["shell", "assistant", "agents"]}
    >
      <InContext frame="page">
        <SidebarProvider className="h-[560px] min-h-0 bg-canvas" shortcut={false}>
          <Sidebar collapsible="icon" className="h-full bg-g-50">
            <SidebarHeader className="px-2 pt-0.5 pb-1 group-data-[collapsible=icon]/sidebar-panel:px-[7px] [&_[data-slot=logo]>span]:transition-opacity group-data-[collapsible=icon]/sidebar-panel:[&_[data-slot=logo]>span]:opacity-0">
              <Logo />
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarMenu>
                  {NAV.map(([label, icon]) => (
                    <SidebarMenuItem key={label}>
                      <SidebarMenuButton isActive={current === label} tooltip={label} onClick={() => setCurrent(label)}>
                        <Icon name={icon} />
                        <span>{label}</span>
                      </SidebarMenuButton>
                      {label === "Approvals" ? <SidebarMenuBadge aria-label="2 waiting">2</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
              <SidebarGroup>
                <SidebarGroupLabel>Your agents</SidebarGroupLabel>
                <SidebarMenu>
                  {AGENTS.slice(0, 3).map((agent) => (
                    <SidebarMenuItem key={agent.id}>
                      <SidebarMenuButton
                        isActive={current === agent.name}
                        tooltip={agent.name}
                        onClick={() => setCurrent(agent.name)}
                      >
                        <AgentAvatar agentId={agent.id} size="sm" />
                        <span>{agent.name}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Help" isActive={current === "Help"} onClick={() => setCurrent("Help")}>
                    <Icon name="help" />
                    <span>Help</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
          </Sidebar>
          <SidebarInset>
            <div className="flex h-[52px] items-center gap-2.5 border-b border-ink/6 px-3">
              <SidebarTrigger />
              <span className="text-body-sm font-semibold">{current}</span>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </InContext>
      <UsageNote
        when="Once, in the app's frame. The assistant's list of chats is a second sidebar of the same parts."
        props={[
          [
            "SidebarProvider storageKey, defaultOpen",
            "Remembers folded or open, per place (the chat page folds by default)."
          ],
          ["Sidebar collapsible", "icon folds to icons; offcanvas hides it."],
          [
            "SidebarMenuButton isActive, tooltip, render",
            "The current page in a blue wash, its name when folded, the router's Link as render."
          ],
          ["SidebarMenuBadge", "A count, with an aria-label in words (“2 waiting”)."]
        ]}
        copy={["Pages are one word, nouns, in the order of the app: Home, Chat, Portfolio."]}
      />
    </KitSection>
  )
}
