import { createFileRoute } from "@tanstack/react-router"
import { BrandScreen } from "../features/landing/screens/BrandScreen.tsx"
import { pageHead } from "../lib/seo/head.ts"

export const Route = createFileRoute("/brand")({
  head: () =>
    pageHead({
      title: "Brand",
      description:
        "bluechip's logo, colors, type, illustrations and social images, ready to download, and how we write.",
      path: "/brand",
      image: "default"
    }),
  component: BrandScreen
})
