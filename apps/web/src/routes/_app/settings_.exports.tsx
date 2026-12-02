import { createFileRoute } from "@tanstack/react-router"
import { exportsAtom } from "../../features/settings/atoms/settings.ts"
import { ExportsScreen } from "../../features/settings/screens/ExportsScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/settings_/exports")({
  head: () => pageHead({ title: "Exports" }),
  loader: () => preload([exportsAtom]),
  component: ExportsScreen
})
