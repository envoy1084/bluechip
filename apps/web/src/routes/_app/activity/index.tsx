import { createFileRoute } from "@tanstack/react-router"
import { ActivityScreen } from "../../../features/activity/screens/ActivityScreen.tsx"
import { IntentRoute } from "../../../features/intents/components/IntentRoute.tsx"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/activity/")({
  head: () => pageHead({ title: "Activity" }),
  component: () => (
    <ActivityScreen
      routeOf={({ intentId, trade }) => intentId === null ? null : <IntentRoute id={intentId} tradeId={trade.id} />}
    />
  )
})
