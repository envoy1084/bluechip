import { createFileRoute } from "@tanstack/react-router"
import { PRICING_DESCRIPTION } from "../features/landing/model/pricing.ts"
import { PricingScreen } from "../features/landing/screens/PricingScreen.tsx"
import { pageHead } from "../lib/seo/head.ts"

export const Route = createFileRoute("/pricing")({
  head: () =>
    pageHead({
      title: "Pricing",
      description: PRICING_DESCRIPTION,
      path: "/pricing",
      image: "default",
      markdown: true
    }),
  component: PricingScreen
})
