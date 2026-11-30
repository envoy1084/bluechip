// What a quoted trade does (`apps/web components/trading/QuoteSummary.tsx`) and a sent trade from its send to its end
// (`features/stocks/components/TradeProgress.tsx`), on the order preview and the outcome.
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import type { ExampleStock } from "../money/examples.ts"
import { QUOTE } from "./examples.ts"

/** The quote's fair-price check: within 1% of Chainlink (0.5% while prices are paused), or how far worse. */
export type FairPrice = "within" | "withinPaused" | "worse"

export function QuoteSummary({ stock, fair = "within" }: { readonly stock: ExampleStock; readonly fair?: FairPrice }) {
  return (
    <OrderPreview>
      <OrderPreviewRow label="Buy">
        <TickerChip symbol={stock.symbol} size="sm" />
        {stock.name}
      </OrderPreviewRow>
      <OrderPreviewRow label="You pay">{formatMoney(QUOTE.usdc)}</OrderPreviewRow>
      <OrderPreviewRow label="Price">{formatMoney(QUOTE.price)} a share</OrderPreviewRow>
      <OrderPreviewRow label="You get about">{formatShareCount(QUOTE.shares)}</OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        {fair === "worse" ?
          <FairPriceCheck passed={false}>1.34% worse than Chainlink's price</FairPriceCheck> :
          <FairPriceCheck>{fair === "withinPaused" ? "Within 0.5%" : "Within 1%"}</FairPriceCheck>}
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">{formatShareCount(QUOTE.minimumOut)}</OrderPreviewRow>
    </OrderPreview>
  )
}

/** The summary's own rows while the quote loads: the labels and the stock are known, only the values shimmer. */
export function QuoteSummarySkeleton({ stock }: { readonly stock: ExampleStock }) {
  const value = (width: string) => (
    <SkeletonBlock
      className={`my-[3px] h-3.5 bg-[linear-gradient(90deg,var(--color-g-200)_0%,var(--color-g-100)_40%,var(--color-g-200)_80%)] ${width}`}
    />
  )
  return (
    <div aria-busy aria-label="Getting a quote">
      <OrderPreview>
        <OrderPreviewRow label="Buy">
          <TickerChip symbol={stock.symbol} size="sm" />
          {stock.name}
        </OrderPreviewRow>
        <OrderPreviewRow label="You pay">{value("w-24")}</OrderPreviewRow>
        <OrderPreviewRow label="Price">{value("w-28")}</OrderPreviewRow>
        <OrderPreviewRow label="You get about">{value("w-28")}</OrderPreviewRow>
        <OrderPreviewRow label="Fair price check">{value("w-20")}</OrderPreviewRow>
        <OrderPreviewRow label="At least, after 0.5% slippage">{value("w-28")}</OrderPreviewRow>
      </OrderPreview>
    </div>
  )
}

/** Where a sent trade is: Base taking it, filled, or not gone through. */
export type TradeEnd = "sending" | "filled" | "failed"

export function TradeProgress({ stock, end }: { readonly stock: ExampleStock; readonly end: TradeEnd }) {
  const money = formatMoney(QUOTE.usdc)

  return (
    <Outcome
      tone={end === "filled" ? "success" : end === "failed" ? "failure" : "pending"}
      title={end === "filled" ?
        `Bought ${money} of ${stock.name}` :
        end === "failed" ?
        "Your buy didn't go through" :
        `Buying ${money} of ${stock.name}`}
      description={end === "filled" ?
        "It's in your portfolio." :
        end === "failed" ?
        "Base didn't take it. Nothing was bought. Your cash is where it was." :
        "Base confirms it in a couple of seconds."}
      actions={end === "sending" ?
        undefined :
        (
          <Button variant={end === "failed" ? "primary" : "secondary"} className="w-full">
            {end === "failed" ? "Try again" : `Buy more ${stock.name}`}
          </Button>
        )}
    >
      {end === "filled" ?
        (
          <OrderPreview>
            <OrderPreviewRow label="Shares bought">{formatShareCount(0.82141)}</OrderPreviewRow>
            <OrderPreviewRow label="Price">{formatMoney(182.61)} a share</OrderPreviewRow>
            <OrderPreviewRow label="You paid">{money}</OrderPreviewRow>
          </OrderPreview>
        ) :
        undefined}
      {end === "failed" ? undefined : <OutcomeLink href="#trade-progress">View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}
