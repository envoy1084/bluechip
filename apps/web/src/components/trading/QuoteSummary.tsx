import type { Quote, Stock } from "@bluechip/domain/market/Market"
import { FeeRow } from "@bluechip/ui/bluechip/fee-row"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import type { ReactNode } from "react"
import { bpsPercent, priceDollars, shareCount, usdcDollars } from "../../lib/amounts.ts"
import type { FeeLine } from "../../lib/feeWords.ts"

const usdc = (units: bigint) => formatMoney(usdcDollars(units))
const shares = (units: bigint) => formatShareCount(shareCount(units))

// The server's fair-price limits: 1% off Chainlink, 0.5% while prices are paused.
const LIVE_LIMIT_BPS = 100
const PAUSED_LIMIT_BPS = 50

/**
 * How far the pool's price is from Chainlink's, from the trader's side (the quote's gap is positive when worse for
 * them). While prices are paused, Chainlink's is the last one before the pause, and the check says so.
 */
function FairPrice({ quote }: Readonly<{ quote: Quote }>) {
  const paused = quote.reference.status === "paused"

  if (quote.gapBps <= (paused ? PAUSED_LIMIT_BPS : LIVE_LIMIT_BPS)) {
    return (
      <FairPriceCheck>
        {paused ? "Within 0.5%" : "Within 1%"}
      </FairPriceCheck>
    )
  }
  return (
    <FairPriceCheck passed={false}>
      {bpsPercent(quote.gapBps).toFixed(2)}% worse than Chainlink's price
      {paused ? " (paused)" : ""}
    </FairPriceCheck>
  )
}

/**
 * What a quoted trade does, in its side's words and in dollars, as the receipt will say it: the stock, what you pay
 * (a buy) or sell (a sell), at what price, what you get about, the fair price check and the least out, bluechip's
 * fee (`fee`, from `useTradeFee`), then any rows of the caller's.
 */
export function QuoteSummary(
  { stock, quote, fee, children }: Readonly<{
    stock: Pick<Stock, "symbol" | "name">
    quote: Quote
    fee?: FeeLine | null
    children?: ReactNode
  }>
) {
  const buying = quote.side === "buy"
  return (
    <OrderPreview>
      <OrderPreviewRow label={buying ? "Buy" : "Sell"}>
        <TickerChip symbol={stock.symbol} size="sm" />
        {stock.name}
      </OrderPreviewRow>
      <OrderPreviewRow label={buying ? "You pay" : "You sell"}>
        {buying ? usdc(quote.usdc) : shares(quote.shares)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Price">{formatMoney(priceDollars(quote.price))} a share</OrderPreviewRow>
      <OrderPreviewRow label="You get about">{buying ? shares(quote.shares) : usdc(quote.usdc)}</OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        <FairPrice quote={quote} />
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">
        {buying ? shares(quote.minimumOut) : usdc(quote.minimumOut)}
      </OrderPreviewRow>
      {fee === undefined || fee === null ?
        null :
        <FeeRow state={fee.state} rate={fee.rate} {...(fee.amount === undefined ? {} : { amount: fee.amount })} />}
      {children}
    </OrderPreview>
  )
}

/** The summary's rows while the quote loads: the labels and the stock are known, only the values shimmer. */
export function QuoteSummarySkeleton(
  { stock, side }: Readonly<{ stock: Stock; side: Quote["side"] }>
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
