import type { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { Logo } from "@bluechip/ui/bluechip/logo"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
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
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { Link, useMatchRoute, useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { adminSignOutAtom } from "../atoms/admin.ts"
import { roleLabel } from "../model/adminAccess.ts"

const PLACES: ReadonlyArray<
  {
    readonly to: "/admin/users" | "/admin/switches" | "/admin/feedback"
    readonly label: string
    readonly icon: IconName
  }
> = [
  { to: "/admin/users", label: "Users", icon: "user" },
  { to: "/admin/switches", label: "Switches", icon: "bolt-off" },
  { to: "/admin/feedback", label: "Feedback", icon: "flag" }
]

// "Ada Lovelace" is "AL"; one name gives its first letter.
const initials = (name: string): string =>
  name.split(/\s+/).filter((part) => part !== "").slice(0, 2).map((part) => part[0]!.toUpperCase()).join("") || "?"

/**
 * The console's frame, as the app's: a sidebar with the lockup marked Admin, the console's places, and who's signed in
 * with their role and Sign out; the page beside it.
 */
export function AdminFrame({ admin, children }: Readonly<{ admin: Admin | undefined; children: ReactNode }>) {
  const signOut = useAtomSet(adminSignOutAtom, { mode: "promise" })
  const navigate = useNavigate()
  const matchRoute = useMatchRoute()

  return (
    <SidebarProvider className="bg-canvas" storageKey="bluechip:admin:sidebar">
      <Sidebar collapsible="icon" label="Admin console" className="bg-g-50">
        <SidebarHeader className="items-center px-2 py-1 group-data-[collapsible=icon]/sidebar-panel:px-[7px] [&_[data-slot=logo]>span]:transition-opacity group-data-[collapsible=icon]/sidebar-panel:[&_[data-slot=logo]>span]:opacity-0">
          <Link to="/admin/users" aria-label="Admin console" className="flex items-center rounded-sm outline-offset-2">
            <Logo />
          </Link>
          <span className="ml-1 self-center rounded-full bg-ink px-2 py-0.5 text-caption-sm font-semibold text-white group-data-[collapsible=icon]/sidebar-panel:hidden">
            Admin
          </span>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Console</SidebarGroupLabel>
            <SidebarMenu>
              {PLACES.map((place) => (
                <SidebarMenuItem key={place.to}>
                  <SidebarMenuButton
                    isActive={matchRoute({ to: place.to, fuzzy: true }) !== false}
                    tooltip={place.label}
                    render={<Link to={place.to} />}
                  >
                    <Icon name={place.icon} />
                    <span>{place.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="flex items-center gap-2.5 rounded-md px-1.5 py-1.5 group-data-[collapsible=icon]/sidebar-panel:px-0">
            {admin === undefined ?
              <SkeletonBlock className="size-8 shrink-0 rounded-full" /> :
              (
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-50 text-caption font-semibold text-blue shadow-[inset_0_0_0_1px_var(--color-blue-100)]"
                >
                  {initials(admin.name)}
                </span>
              )}
            <span className="grid min-w-0 gap-0.5 group-data-[collapsible=icon]/sidebar-panel:hidden">
              {admin === undefined ?
                <SkeletonBlock className="h-3.5 w-24 rounded-sm" /> :
                (
                  <>
                    <span className="truncate text-label font-semibold text-ink">{admin.name}</span>
                    <StatusPill tone={admin.role === "admin" ? "pending" : "neutral"}>
                      {roleLabel(admin.role)}
                    </StatusPill>
                  </>
                )}
            </span>
          </div>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="Sign out"
                onClick={() => void signOut().then(() => navigate({ to: "/admin/signin" }))}
              >
                <Icon name="logout" />
                <span>Sign out</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  )
}

/**
 * A console page, as the app's: a top bar with its icon, title, a line under it and its actions, then the page in a
 * wide column.
 */
export function AdminPage(
  { title, sub, icon, actions, children, className }: Readonly<{
    title: ReactNode
    sub?: ReactNode
    icon?: IconName
    actions?: ReactNode
    children: ReactNode
    className?: string
  }>
) {
  return (
    <>
      <header className="sticky top-0 z-10 flex min-h-[60px] items-center justify-between gap-3 border-b border-ink/6 bg-canvas/90 px-4 py-2.5 backdrop-blur md:px-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <SidebarTrigger className="-ml-1.5" />
          {icon === undefined ?
            null :
            (
              <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-white text-g-700 shadow-e1">
                <Icon name={icon} size={16} />
              </span>
            )}
          <div className="grid min-w-0">
            <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
            {sub === undefined
              ? null
              : <span className="line-clamp-2 text-label-sm text-g-500 md:line-clamp-1">{sub}</span>}
          </div>
        </div>
        {actions === undefined ? null : <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] content-start px-4 pt-[18px] pb-7 md:px-8 md:pt-7 md:pb-14">
        <div className={cn("mx-auto grid w-full max-w-[1040px] grid-cols-[minmax(0,1fr)] gap-6", className)}>
          {children}
        </div>
      </div>
    </>
  )
}
