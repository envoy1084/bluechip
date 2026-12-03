import type { Stock } from "@bluechip/domain/market/Market"
import { Spinner } from "@bluechip/ui/components/spinner"
import { QuoteSummary, QuoteSummarySkeleton } from "../../../../../components/trading/QuoteSummary.tsx"
import type { useQuote } from "../../../../../hooks/useQuote.ts"
import { routeOfQuote, useTradeFee } from "../../../../../hooks/useTradeFee.ts"
import type { useIntentPreview } from "../../../hooks/useIntentPreview.ts"
import { DecisionNote } from "../../DecisionNote.tsx"

/**
 * What the trade would do and what the agent's rules would decide, while you type: the quote and bluechip's fee, then
 * that it sends it,
 * needs your Face ID, a rule blocks it, or it waits (and until when).
 */
export function AgentTradeCheck(
  { stock, side, quote, preview }: Readonly<{
    stock: Stock | undefined
    side: "buy" | "sell"
    quote: ReturnType<typeof useQuote>
    preview: ReturnType<typeof useIntentPreview>
  }>
) {
  const ready = quote.status === "ready" ? quote.quote : null
  const fee = useTradeFee(
    ready === null ? null : routeOfQuote(ready),
    ready === null ? "" : String(ready.quotedAt.epochMilliseconds)
  )

  return (
    <>
      {stock !== undefined && quote.status === "loading" && <QuoteSummarySkeleton stock={stock} side={side} />}
      {stock !== undefined && quote.status === "ready" && <QuoteSummary stock={stock} quote={quote.quote} fee={fee} />}
      {quote.status === "failed" && <p className="text-label-sm text-loss">{quote.message}</p>}

      <div aria-live="polite" className="empty:hidden">
        {preview.status === "loading" ?
          (
            <p className="flex items-center gap-2 text-label-sm text-g-500">
              <Spinner size={14} />Checking its rules…
            </p>
          ) :
          null}
        {preview.status === "ready" ? <DecisionNote decision={preview.decision} /> : null}
        {preview.status === "failed" ? <p className="text-label-sm text-loss">{preview.message}</p> : null}
      </div>
    </>
  )
}
