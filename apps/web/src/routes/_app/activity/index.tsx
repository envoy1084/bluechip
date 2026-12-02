import { createFileRoute } from "@tanstack/react-router"
import { activityAtom } from "../../../atoms/activity.ts"
import { agentsAtom } from "../../../atoms/agents.ts"
import { unsentIntentsAtom } from "../../../features/activity/atoms/activity.ts"
import { ActivityScreen } from "../../../features/activity/screens/ActivityScreen.tsx"
import { IntentRoute } from "../../../features/intents/components/IntentRoute.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/activity/")({
  head: () => pageHead({ title: "Activity" }),
  loader: () =>
    preload([activityAtom("all all"), agentsAtom, unsentIntentsAtom("blocked"), unsentIntentsAtom("waiting")]),
  component: () => (
    <ActivityScreen
      routeOf={({ intentId, trade }) => intentId === null ? null : <IntentRoute id={intentId} tradeId={trade.id} />}
    />
  )
})
