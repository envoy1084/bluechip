import { createFileRoute } from "@tanstack/react-router"
import { meAtom } from "../../atoms/account.ts"
import { myNameAtom, profileSettingsAtom } from "../../atoms/names.ts"
import { planAtom } from "../../atoms/plan.ts"
import { SettingsScreen } from "../../features/settings/screens/SettingsScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings")({
  head: () => pageHead({ title: "Settings" }),
  // Your plan (the assistant model row), your name and its profile too, so nothing in Settings arrives late.
  loader: () => preload([meAtom, planAtom, myNameAtom, profileSettingsAtom]),
  component: SettingsScreen
})
