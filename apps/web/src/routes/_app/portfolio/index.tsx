import { RequestId } from "@bluechip/domain/Ids"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect } from "react"
import { cashDialogAtom, withdrawPrefillAtom } from "../../../atoms/cashDialog.ts"
import { portfolioAtom } from "../../../atoms/portfolio.ts"
import { performanceAtom } from "../../../features/portfolio/atoms/performance.ts"
import { PortfolioScreen } from "../../../features/portfolio/screens/PortfolioScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageHead } from "../../../lib/seo/head.ts"
import { withdrawalSearch } from "../../../lib/withdrawalSearch.ts"

// `?withdrawTo=…&withdrawAmount=…` (the assistant's withdrawal card, a chat's link) opens the withdraw review filled in.
export const Route = createFileRoute("/_app/portfolio/")({
  head: () => pageHead({ title: "Portfolio" }),
  validateSearch: withdrawalSearch,
  loader: () => preload([portfolioAtom, performanceAtom]),
  component: PortfolioPage
})

function PortfolioPage() {
  const { withdrawTo, withdrawAmount } = Route.useSearch()
  const navigate = Route.useNavigate()
  const prefill = useAtomSet(withdrawPrefillAtom)
  const openCash = useAtomSet(cashDialogAtom)

  useEffect(() => {
    if (withdrawTo === undefined) return
    prefill({
      to: withdrawTo,
      amount: withdrawAmount === undefined ? null : BigInt(withdrawAmount),
      requestId: RequestId.make(crypto.randomUUID())
    })
    openCash("withdraw")
    // Taken once: a reload or Back doesn't open it again.
    void navigate({ search: {}, replace: true })
  }, [withdrawTo, withdrawAmount, prefill, openCash, navigate])

  return <PortfolioScreen />
}
