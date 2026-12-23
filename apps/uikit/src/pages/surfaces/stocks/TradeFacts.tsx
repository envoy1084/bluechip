// What a quoted trade does (`apps/web components/trading/QuoteSummary.tsx`) and a sent trade from its send to its end
// (`features/stocks/components/TradeProgress.tsx`), on the order preview and the outcome.
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import type { ExampleStock } from "../money/examples.ts"
import { QUOTE, quotedPrice } from "./examples.ts"

/** The quote's fair-price check: within 1% of Chainlink (0.5% while prices are paused), or how far worse. */
export type FairPrice = "within" | "withinPaused" | "worse"

/** A buy or a sale of `dollars` of the stock, quoted a touch over its price, in its side's words. */
export function QuoteSummary({ stock, fair = "within", side = "buy", dollars = QUOTE.usdc }: {
  readonly stock: ExampleStock
  readonly fair?: FairPrice
  readonly side?: "buy" | "sell"
  readonly dollars?: number
}) {
  const price = quotedPrice(stock.price)
  const shares = dollars / price
  const buying = side === "buy"

  return (
    <OrderPreview>
      <OrderPreviewRow label={buying ? "Buy" : "Sell"}>
        <TickerChip symbol={stock.symbol} size="sm" />
        {stock.name}
      </OrderPreviewRow>
      <OrderPreviewRow label={buying ? "You pay" : "You sell"}>
        {buying ? formatMoney(dollars) : formatShareCount(shares)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Price">{formatMoney(price)} a share</OrderPreviewRow>
      <OrderPreviewRow label="You get about">
        {buying ? formatShareCount(shares) : formatMoney(dollars)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        {fair === "worse" ?
          <FairPriceCheck passed={false}>1.34% {buying ? "above" : "below"} Chainlink</FairPriceCheck> :
          <FairPriceCheck>{fair === "withinPaused" ? "Within 0.5%" : "Within 1%"}</FairPriceCheck>}
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">
        {buying ? formatShareCount(shares * 0.995) : formatMoney(dollars * 0.995)}
      </OrderPreviewRow>
    </OrderPreview>
  )
}

/** The summary's own rows while the quote loads: the labels and the stock are known, only the values shimmer. */
export function QuoteSummarySkeleton(
  { stock, side = "buy" }: { readonly stock: ExampleStock; readonly side?: "buy" | "sell" }
) {
  // The summary sits in a grey well, so its bars shimmer a shade darker than on white.
  const value = (width: string) => (
    <SkeletonBlock
      className={`my-[3px] h-3.5 bg-[linear-gradient(90deg,var(--color-g-200)_0%,var(--color-g-100)_40%,var(--color-g-200)_80%)] ${width}`}
    />
  )
  return (
    <div aria-busy aria-label="Getting a quote">
      <OrderPreview>
        <OrderPreviewRow label={side === "buy" ? "Buy" : "Sell"}>
          <TickerChip symbol={stock.symbol} size="sm" />
          {stock.name}
        </OrderPreviewRow>
        <OrderPreviewRow label={side === "buy" ? "You pay" : "You sell"}>{value("w-24")}</OrderPreviewRow>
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

/**
 * A sent trade in `tradeOutcome`'s words: a buy by its dollars, a sale by its shares; on its way, what it filled at,
 * or that Base turned it down.
 */
export function TradeProgress({ stock, end, side = "buy", dollars = QUOTE.usdc, onNext }: {
  readonly stock: ExampleStock
  readonly end: TradeEnd
  readonly side?: "buy" | "sell"
  readonly dollars?: number
  /** Buy more or Trade again, or Try again. */
  readonly onNext?: () => void
}) {
  const price = quotedPrice(stock.price)
  const buying = side === "buy"
  const what = `${buying ? formatMoney(dollars) : formatShareCount(dollars / price)} of ${stock.name}`

  return (
    <Outcome
      tone={end === "filled" ? "success" : end === "failed" ? "failure" : "pending"}
      title={end === "filled" ?
        `${buying ? "Bought" : "Sold"} ${what}` :
        end === "failed" ?
        `Your ${side} didn't go through` :
        `${buying ? "Buying" : "Selling"} ${what}`}
      description={end === "failed" ?
        "Base turned it down. You can try again in a moment." :
        end === "sending" ?
        "Confirming on Base, usually a few seconds." :
        undefined}
      actions={end === "sending" ?
        undefined :
        (
          <Button variant={end === "failed" ? "primary" : "secondary"} className="w-full" onClick={onNext}>
            {end === "failed" ? "Try again" : buying ? `Buy more ${stock.name}` : "Trade again"}
          </Button>
        )}
    >
      {end === "filled" ?
        (
          <OrderPreview>
            <OrderPreviewRow label={buying ? "Shares bought" : "Shares sold"}>
              {formatShareCount(dollars / price)}
            </OrderPreviewRow>
            <OrderPreviewRow label="Price">{formatMoney(price)} a share</OrderPreviewRow>
            <OrderPreviewRow label={buying ? "You paid" : "You got"}>{formatMoney(dollars)}</OrderPreviewRow>
          </OrderPreview>
        ) :
        undefined}
      {end === "filled" ? <OutcomeLink href="#trade-progress">View on BaseScan</OutcomeLink> : undefined}
    </Outcome>
  )
}
