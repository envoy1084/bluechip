import type { Intent } from "@bluechip/domain/intents/Intent"
import type { Quote, StockSymbol } from "@bluechip/domain/market/Market"
import { OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { gasSettingAtom } from "../../../../atoms/gas.ts"
import { QuoteSummary } from "../../../../components/trading/QuoteSummary.tsx"
import { routePreview } from "../../../../lib/routePreview.ts"
import { useApprovalRoute } from "../../hooks/useApprovalRoute.ts"

/**
 * What your prepared trade does at the quoted price, the way it would go to market now and the gas it costs with who
 * pays it, then why that route; the route's rows keep their place while it's read.
 */
export function ApprovalQuote(
  { intent, quote, nameOf }: Readonly<{
    intent: Pick<Intent, "leg">
    quote: Quote
    nameOf: (symbol: StockSymbol) => string
  }>
) {
  const route = useApprovalRoute(intent, quote)
  const setting = useAtomValue(gasSettingAtom)
  const gas = AsyncResult.isSuccess(setting) ?
    { mode: setting.value.mode, sponsoredLeft: setting.value.sponsored.usedUsd < setting.value.sponsored.limitUsd } :
    null

  const preview = route.status === "ready" ? routePreview(route.plan, quote, gas) : null
  const value = (text: string | undefined) =>
    route.status === "failed" ?
      <span className="font-normal text-g-500">Not available right now</span> :
      text ?? <SkeletonBlock className="my-[3px] h-3.5 w-32" />
  const why = route.status === "failed" ?
    "We couldn't compare routes just now. The trade still goes the best way we find when it's sent." :
    preview?.why ?? null

  return (
    <div className="grid gap-2">
      <QuoteSummary stock={{ symbol: intent.leg.symbol, name: nameOf(intent.leg.symbol) }} quote={quote}>
        <OrderPreviewRow label="Route">{value(preview?.route)}</OrderPreviewRow>
        <OrderPreviewRow label="Gas">{value(preview?.gas)}</OrderPreviewRow>
      </QuoteSummary>
      <p className="flex min-h-5 items-start gap-1.5 px-1 text-label-sm text-g-500">
        <Icon name="info" size={14} className="mt-[3px] shrink-0 text-g-400" />
        {why === null ? <SkeletonBlock className="my-[3px] h-3.5 w-3/4" /> : <span>{why}</span>}
      </p>
    </div>
  )
}
