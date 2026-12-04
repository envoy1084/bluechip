import { createFileRoute, redirect } from "@tanstack/react-router"
import { SidebarAgents, SidebarPauseAll } from "../features/agents/components/SidebarAgents.tsx"
import { FeedbackDialog } from "../features/feedback/components/FeedbackDialog.tsx"
import { CashDialogs } from "../features/funding/components/CashDialogs.tsx"
import { useApprovalCount } from "../features/intents/hooks/useApprovalCount.ts"
import { NameDialogs } from "../features/names/components/NameDialogs.tsx"
import { NotificationBell } from "../features/notifications/components/NotificationBell.tsx"
import { AppLayout } from "../features/shell/screens/AppLayout.tsx"
import { useDetectTimeZone } from "../hooks/useDetectTimeZone.ts"

// Signed-in pages render in the browser: they need the session cookie and the live stream. Links sent before the
// approvals page replaced the approvals sheet (`?sheet=approvals`, in notifications and chats) lead to the page.
export const Route = createFileRoute("/_app")({
  ssr: false,
  beforeLoad: ({ location }) => {
    if (new URLSearchParams(location.searchStr).get("sheet") === "approvals") throw redirect({ to: "/approvals" })
  },
  component: AppRoute
})

function AppRoute() {
  const approvals = useApprovalCount()
  useDetectTimeZone()

  return (
    <AppLayout
      approvals={approvals}
      agents={<SidebarAgents />}
      pauseAll={<SidebarPauseAll />}
      dialogs={
        <>
          <CashDialogs />
          <NameDialogs />
          <FeedbackDialog />
        </>
      }
      topBar={<NotificationBell />}
    />
  )
}
