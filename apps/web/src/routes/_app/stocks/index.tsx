import { createFileRoute } from "@tanstack/react-router"
import { stocksAtom } from "../../../atoms/market.ts"
import { StocksScreen } from "../../../features/stocks/screens/StocksScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"

export const Route = createFileRoute("/_app/stocks/")({
  head: () => pageHead({ title: "Stocks" }),
  loader: () => preload([stocksAtom]),
  component: StocksScreen
})
