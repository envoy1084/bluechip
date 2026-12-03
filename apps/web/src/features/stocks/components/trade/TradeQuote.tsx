import type { Quote, Stock } from "@bluechip/domain/market/Market"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { QuoteSummary, QuoteSummarySkeleton } from "../../../../components/trading/QuoteSummary.tsx"
import type { useQuote } from "../../../../hooks/useQuote.ts"
import { routeOfQuote, useTradeFee } from "../../../../hooks/useTradeFee.ts"

/** The quoted trade before Face ID: what it does and bluechip's fee on it, or why there's no quote. */
export function TradeQuote(
  { stock, side, quote }: Readonly<{
    stock: Stock
    side: Quote["side"]
    quote: ReturnType<typeof useQuote>
  }>
) {
  const ready = quote.status === "ready" ? quote.quote : null
  const fee = useTradeFee(
    ready === null ? null : routeOfQuote(ready),
    ready === null ? "" : String(ready.quotedAt.epochMilliseconds)
  )

  if (quote.status === "idle") return null
  if (quote.status === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>{quote.message}</AlertDescription>
      </Alert>
    )
  }
  if (quote.status === "loading") return <QuoteSummarySkeleton stock={stock} side={side} />
  return <QuoteSummary stock={stock} quote={quote.quote} fee={fee} />
}
