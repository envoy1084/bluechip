import { Logo } from "@bluechip/ui/bluechip/logo"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail
} from "@bluechip/ui/components/sidebar"
import { Icon } from "@bluechip/ui/icons/icon"
import { FrameActionsProvider } from "@bluechip/ui/layout/frame-actions"
import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { Link, Navigate, Outlet, useMatchRoute, useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type { ReactNode } from "react"
import { meAtom } from "../../../atoms/account.ts"
import { feedbackDialogAtom } from "../../../atoms/feedback.ts"
import { PaperBadge, PaperBanner } from "../../../components/layout/PaperBadge.tsx"
import { SwitchBanners } from "../../../components/layout/SwitchBanners.tsx"
import { SignedIn } from "../../../components/SignedIn.tsx"
import { liveEventAtom } from "../../../lib/api/events.ts"
import { CommandPalette } from "../components/CommandPalette.tsx"
import { PAGES } from "../model/navigation.ts"

/**
 * The frame of every signed-in page: the sidebar's navigation (and Feedback), ⌘K's palette and the go-to keys,
 * then the page. What other features show in it comes
 * from the route: the approvals badge count, the sidebar's agents and kill switch, the cash dialogs, and what every
 * page's top bar ends with (the notifications panel).
 */
export function AppLayout(
  { approvals, agents, pauseAll, dialogs, topBar }: Readonly<{
    approvals: number
    agents: ReactNode
    pauseAll: ReactNode
    dialogs: ReactNode
    topBar: ReactNode
  }>
) {
  const matchRoute = useMatchRoute()
  const onChat = matchRoute({ to: "/chat/{-$conversationId}", fuzzy: true }) !== false
  // Answering eligibility reads the account again: until that answer comes, the one shown may be from before it.
  const rereading = AsyncResult.isWaiting(useAtomValue(meAtom))
  const askFeedback = useAtomSet(feedbackDialogAtom)
  return (
    <SignedIn>
      {(me) =>
        me.user.eligibility !== "outsideUs" ?
          (rereading ? null : <Navigate to="/welcome/eligibility" />) :
          (
            <SidebarProvider
              className="bg-canvas"
              // The chat page has its own chats sidebar, so the app's folds there by default; each keeps what you set.
              storageKey={onChat ? "bluechip:sidebar:chat" : "bluechip:sidebar"}
              defaultOpen={!onChat}
            >
              <LiveUpdates />
              <GoToShortcuts />
              <CommandPalette />
              {dialogs}
              <Sidebar collapsible="icon" className="bg-g-50">
                <SidebarHeader className="px-2 pt-0.5 pb-1 group-data-[collapsible=icon]/sidebar-panel:px-[7px] [&_[data-slot=logo]>span]:transition-opacity group-data-[collapsible=icon]/sidebar-panel:[&_[data-slot=logo]>span]:opacity-0">
                  <Link to="/home" aria-label="bluechip, home" className="rounded-sm outline-offset-2">
                    <Logo />
                  </Link>
                  <PaperBadge className="ml-2 self-start group-data-[collapsible=icon]/sidebar-panel:hidden" />
                </SidebarHeader>
                <SidebarContent>
                  <SidebarGroup>
                    <SidebarMenu>
                      {PAGES.map((item) => (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton
                            // An agent's pages and New agent light their own rows under "Your agents", not Agents.
                            isActive={matchRoute({ to: item.to, fuzzy: item.to !== "/agents" }) !== false}
                            tooltip={item.label}
                            render={<Link to={item.to} params={{ conversationId: undefined }} />}
                          >
                            <Icon name={item.icon} />
                            <span>{item.label}</span>
                          </SidebarMenuButton>
                          {item.to === "/approvals" && approvals > 0 ?
                            <SidebarMenuBadge aria-label={`${approvals} waiting`}>{approvals}</SidebarMenuBadge> :
                            null}
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroup>
                  {agents}
                </SidebarContent>
                <SidebarFooter>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton tooltip="Help" render={<Link to="/help" />}>
                        <Icon name="help" />
                        <span>Help</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        tooltip="Feedback"
                        onClick={() => askFeedback({ kind: null, about: {}, rating: null })}
                      >
                        <Icon name="flag" />
                        <span>Feedback</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                  {pauseAll}
                </SidebarFooter>
                <SidebarRail />
              </Sidebar>
              {/* The chat fills the screen under any banners, its composer always in sight; other pages scroll. */}
              <SidebarInset className={onChat ? "h-svh" : undefined}>
                <PaperBanner />
                <SwitchBanners />
                <FrameActionsProvider value={topBar}>
                  <Outlet />
                </FrameActionsProvider>
              </SidebarInset>
            </SidebarProvider>
          )}
    </SignedIn>
  )
}

/** Keeps the live event stream open while signed-in pages are shown. */
function LiveUpdates() {
  useAtomMount(liveEventAtom)
  return null
}

/** G then A, P or S goes to agents, portfolio or stocks; ⌘K opens the palette for the rest. */
function GoToShortcuts() {
  const navigate = useNavigate()
  useHotkeys(PAGES.flatMap((page) =>
    page.hotkey === undefined ? [] : [{
      hotkey: page.hotkey,
      callback: () => void navigate({ to: page.to, params: { conversationId: undefined } }),
      options: { meta: { name: `Go to ${page.label.toLowerCase()}` } }
    }]
  ))
  return null
}
