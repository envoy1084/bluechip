import { createFileRoute } from "@tanstack/react-router"
import { meAtom } from "../../atoms/account.ts"
import { notificationSettingsAtom } from "../../features/notifications/atoms/notifications.ts"
import { NotificationSettingsScreen } from "../../features/notifications/screens/NotificationSettingsScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/notifications")({
  head: () => pageHead({ title: "Notifications" }),
  loader: () => preload([meAtom, notificationSettingsAtom]),
  component: NotificationSettingsScreen
})
