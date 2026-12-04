import { createFileRoute } from "@tanstack/react-router"
import { NameScreen } from "../../features/auth/screens/NameScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

export const Route = createFileRoute("/welcome/name")({
  head: () => pageHead({ title: "Pick your name" }),
  ssr: false,
  component: NameScreen
})
