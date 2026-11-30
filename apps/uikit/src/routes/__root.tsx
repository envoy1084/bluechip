import { Logo } from "@bluechip/ui/bluechip/logo"
import { Input } from "@bluechip/ui/components/input"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger
} from "@bluechip/ui/components/sidebar"
import { Icon } from "@bluechip/ui/icons/icon"
import { SweepProvider } from "@bluechip/ui/motion/sweep"
import { createRootRoute, Link, Outlet, useMatchRoute } from "@tanstack/react-router"
import { useState } from "react"
import { anchorOf, KIT } from "../kit/registry.ts"

export const Route = createRootRoute({ component: KitLayout })

// The kit in the web app's own frame: its sidebar (folding to icons, as the app's does) with the kit's pages and a
// search, then the page.
function KitLayout() {
  const matchRoute = useMatchRoute()
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const found = needle === "" ?
    [] :
    KIT.flatMap((group) =>
      group.pages.flatMap((page) =>
        [page.label, ...page.components]
          .filter((name) => name.toLowerCase().includes(needle))
          .map((name) => ({ page, name, hash: name === page.label ? undefined : anchorOf(name) }))
      )
    ).slice(0, 12)

  return (
    <SidebarProvider className="bg-canvas" storageKey="bluechip:kit:sidebar">
      <Sidebar collapsible="icon" className="bg-g-50">
        <SidebarHeader className="px-2 pt-0.5 pb-1 group-data-[collapsible=icon]/sidebar-panel:px-[7px] [&_[data-slot=logo]>span]:transition-opacity group-data-[collapsible=icon]/sidebar-panel:[&_[data-slot=logo]>span]:opacity-0">
          <Link to="/" aria-label="Kit home" className="rounded-sm outline-offset-2">
            <Logo />
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <div className="w-full px-2 pt-1 pb-1.5 group-data-[collapsible=icon]/sidebar-panel:hidden">
            <Input
              size="sm"
              type="search"
              placeholder="Find a component"
              aria-label="Find a component"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {needle === "" ?
            KIT.map((group) => (
              <SidebarGroup key={group.label}>
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                <SidebarMenu>
                  {group.pages.map((page) => (
                    <SidebarMenuItem key={page.to}>
                      <SidebarMenuButton
                        isActive={matchRoute({ to: page.to }) !== false}
                        tooltip={page.label}
                        render={<Link to={page.to} />}
                      >
                        <Icon name={page.icon} />
                        <span>{page.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            )) :
            (
              <SidebarGroup>
                <SidebarMenu>
                  {found.length === 0 ? <p className="px-2.5 text-body-sm text-g-500">Nothing by that name.</p> : null}
                  {found.map(({ hash, name, page }) => (
                    <SidebarMenuItem key={`${page.to}#${name}`}>
                      <SidebarMenuButton
                        render={<Link to={page.to} {...(hash === undefined ? {} : { hash })} />}
                        onClick={() => setQuery("")}
                      >
                        <Icon name={page.icon} />
                        <span>{name}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            )}
        </SidebarContent>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <div className="sticky top-0 z-10 flex h-12 items-center px-3 md:hidden">
          <SidebarTrigger />
        </div>
        <SweepProvider>
          <Outlet />
        </SweepProvider>
      </SidebarInset>
    </SidebarProvider>
  )
}
