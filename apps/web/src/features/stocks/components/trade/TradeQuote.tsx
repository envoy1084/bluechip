import type { Quote, Stock } from "@bluechip/domain/market/Market"
import { OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { QuoteSummary, QuoteSummarySkeleton } from "../../../../components/trading/QuoteSummary.tsx"
import type { useQuote } from "../../../../hooks/useQuote.ts"
import { type GasStanding, routePreview } from "../../../../lib/routePreview.ts"
import type { useRoutePreview } from "../../hooks/useRoutePreview.ts"

const ROUTE_ROWS = ["Route", "Gas"]

/** Why the route won, under the summary; it keeps its line while the route is read. */
function RouteWhy({ why }: Readonly<{ why: string | null }>) {
  return (
    <p className="flex min-h-5 items-start gap-1.5 px-1 text-label-sm text-g-500">
      <Icon name="info" size={14} className="mt-[3px] shrink-0 text-g-400" />
      {why === null ? <SkeletonBlock className="my-[3px] h-3.5 w-3/4" /> : <span>{why}</span>}
    </p>
  )
}

/**
 * The quoted trade before Face ID: what it does, then the route it would go with, its gas and who pays, and why that
 * route. A route that couldn't be read says so; the trade still goes the best way the server finds when it's sent.
 */
export function TradeQuote(
  { stock, side, quote, route, gas }: Readonly<{
    stock: Stock
    side: Quote["side"]
    quote: ReturnType<typeof useQuote>
    route: ReturnType<typeof useRoutePreview>
    gas: GasStanding | null
  }>
) {
  if (quote.status === "idle") return null
  if (quote.status === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>{quote.message}</AlertDescription>
      </Alert>
    )
  }
  if (quote.status === "loading") {
    return (
      <div className="grid gap-2">
        <QuoteSummarySkeleton stock={stock} side={side} extra={ROUTE_ROWS} />
        <RouteWhy why={null} />
      </div>
    )
  }

  const preview = route.status === "ready" ? routePreview(route.plan, quote.quote, gas) : null
  const value = (text: string | undefined) =>
    route.status === "failed" ?
      <span className="font-normal text-g-500">Not available right now</span> :
      text ?? <SkeletonBlock className="my-[3px] h-3.5 w-32" />

  return (
    <div className="grid gap-2">
      <QuoteSummary stock={stock} quote={quote.quote}>
        <OrderPreviewRow label="Route">{value(preview?.route)}</OrderPreviewRow>
        <OrderPreviewRow label="Gas">{value(preview?.gas)}</OrderPreviewRow>
      </QuoteSummary>
      {route.status === "failed" ?
        (
          <RouteWhy why="We couldn't compare routes just now. The trade still goes the best way we find when it's sent." />
        ) :
        <RouteWhy why={preview?.why ?? null} />}
    </div>
  )
}
