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

/** A buy or a sale of `dollars` of the stock, quoted a touch over its price. */
export function QuoteSummary({ stock, fair = "within", side = "buy", dollars = QUOTE.usdc, route = false }: {
  readonly stock: ExampleStock
  readonly fair?: FairPrice
  readonly side?: "buy" | "sell"
  readonly dollars?: number
  /** Your own trade: the route it would go with and its gas, before Face ID. */
  readonly route?: boolean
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
      <OrderPreviewRow label={buying ? "You pay" : "You sell about"}>
        {buying ? formatMoney(dollars) : formatShareCount(shares)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Price">{formatMoney(price)} a share</OrderPreviewRow>
      <OrderPreviewRow label={buying ? "You get about" : "You get"}>
        {buying ? formatShareCount(shares) : formatMoney(dollars)}
      </OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        {fair === "worse" ?
          <FairPriceCheck passed={false}>1.34% worse than Chainlink's price</FairPriceCheck> :
          <FairPriceCheck>{fair === "withinPaused" ? "Within 0.5%" : "Within 1%"}</FairPriceCheck>}
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">
        {buying ? formatShareCount(shares * 0.995) : formatMoney(dollars * 0.995)}
      </OrderPreviewRow>
      {route ?
        (
          <>
            <OrderPreviewRow label="Route">Through WETH</OrderPreviewRow>
            <OrderPreviewRow label="Gas">About $0.04, paid by bluechip</OrderPreviewRow>
          </>
        ) :
        null}
    </OrderPreview>
  )
}

/** The summary's own rows while the quote loads: the labels and the stock are known, only the values shimmer. */
export function QuoteSummarySkeleton(
  { stock, route = false }: { readonly stock: ExampleStock; readonly route?: boolean }
) {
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
        {route ?
          (
            <>
              <OrderPreviewRow label="Route">{value("w-32")}</OrderPreviewRow>
              <OrderPreviewRow label="Gas">{value("w-32")}</OrderPreviewRow>
            </>
          ) :
          null}
      </OrderPreview>
    </div>
  )
}

/** Where a sent trade is: Base taking it, filled, or not gone through. */
export type TradeEnd = "sending" | "filled" | "failed"

export function TradeProgress({ stock, end, side = "buy", dollars = QUOTE.usdc, onNext }: {
  readonly stock: ExampleStock
  readonly end: TradeEnd
  readonly side?: "buy" | "sell"
  readonly dollars?: number
  /** Buy more, or Try again. */
  readonly onNext?: () => void
}) {
  const money = formatMoney(dollars)
  const price = quotedPrice(stock.price)
  const buying = side === "buy"

  return (
    <Outcome
      tone={end === "filled" ? "success" : end === "failed" ? "failure" : "pending"}
      title={end === "filled" ?
        `${buying ? "Bought" : "Sold"} ${money} of ${stock.name}` :
        end === "failed" ?
        `Your ${buying ? "buy" : "sale"} didn't go through` :
        `${buying ? "Buying" : "Selling"} ${money} of ${stock.name}`}
      description={end === "filled" ?
        buying ? "It's in your portfolio." : "The cash is in your account." :
        end === "failed" ?
        `Base didn't take it. Nothing was ${buying ? "bought" : "sold"}. Your ${
          buying ? "cash is" : "shares are"
        } where it was.` :
        "Base confirms it in a couple of seconds."}
      actions={end === "sending" ?
        undefined :
        (
          <Button variant={end === "failed" ? "primary" : "secondary"} className="w-full" onClick={onNext}>
            {end === "failed" ? "Try again" : `${buying ? "Buy" : "Sell"} more ${stock.name}`}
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
            <OrderPreviewRow label={buying ? "You paid" : "You got"}>{money}</OrderPreviewRow>
          </OrderPreview>
        ) :
        undefined}
      {end === "failed" ? undefined : <OutcomeLink href="#trade-progress">View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}
