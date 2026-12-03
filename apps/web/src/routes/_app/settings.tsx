import { createFileRoute } from "@tanstack/react-router"
import { meAtom } from "../../atoms/account.ts"
import { SettingsScreen } from "../../features/settings/screens/SettingsScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings")({
  head: () => pageHead({ title: "Settings" }),
  loader: () => preload([meAtom]),
  component: SettingsScreen
})
