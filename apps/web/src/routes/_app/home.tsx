import { useAtomValue } from "@effect/atom-react/Hooks"
import { createFileRoute } from "@tanstack/react-router"
import { meAtom } from "../../atoms/account.ts"
import { activityAtom } from "../../atoms/activity.ts"
import { agentsAtom } from "../../atoms/agents.ts"
import { approvalsAtom } from "../../atoms/approvals.ts"
import { portfolioAtom } from "../../atoms/portfolio.ts"
import { accountRecoveryAtom } from "../../atoms/recovery.ts"
import { HomeAgents } from "../../features/agents/components/home/HomeAgents.tsx"
import { automationsAtom } from "../../features/automations/atoms/automations.ts"
import { useListedAutomations } from "../../features/automations/hooks/useListedAutomations.ts"
import { HomeScreen } from "../../features/home/screens/HomeScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/home")({
  loader: () =>
    preload([
      meAtom,
      portfolioAtom,
      agentsAtom,
      accountRecoveryAtom,
      approvalsAtom,
      automationsAtom("all"),
      activityAtom("trades all")
    ]),
  head: () => pageHead({ title: "Home" }),
  component: HomePage
})

function HomePage() {
  const navigate = Route.useNavigate()

  return (
    <HomeScreen
      approvals={useAtomValue(approvalsAtom)}
      automations={useListedAutomations("all").listed}
      agents={<HomeAgents />}
      onReviewApprovals={() => void navigate({ to: "/approvals" })}
    />
  )
}
