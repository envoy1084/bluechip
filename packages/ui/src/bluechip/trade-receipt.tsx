import { SkeletonBlock } from "../components/skeleton.tsx"
import { cn } from "../lib/cn.ts"
import { formatMoney, formatShareCount } from "../lib/format.ts"
import { OrderPreview, OrderPreviewRow } from "./order-preview.tsx"
import { OutcomeLink } from "./outcome.tsx"
import { TickerChip } from "./ticker-chip.tsx"

export interface TradeReceiptProps {
  readonly side: "buy" | "sell"
  readonly symbol: string
  readonly name: string
  readonly shares: number
  /** The price it filled at, for one share. */
  readonly price: number
  /** What was paid or received, in dollars. */
  readonly total: number
  /** Who sent it: "You", or the agent's name. */
  readonly by: string
  /** When it filled: "Today at 09:41". */
  readonly when: string
  /** The transaction on the network's explorer (BaseScan), for the link under it. */
  readonly txUrl?: string
  /** Its own heading (what moved, who and when). Off where the page around it already says so, as a sheet's title. */
  readonly header?: boolean
  readonly className?: string
}

/**
 * A filled trade, kept: what moved, at what price, who sent it and when, with the transaction on Base. For an
 * activity's detail; the moment a trade fills is an `Outcome`.
 */
export function TradeReceipt(
  { side, symbol, name, shares, price, total, by, when, txUrl, header = true, className }: TradeReceiptProps
) {
  const buying = side === "buy"

  return (
    <section
      data-slot="trade-receipt"
      aria-label={`${buying ? "Bought" : "Sold"} ${name}`}
      className={cn("grid gap-3.5 rounded-lg bg-white p-5 shadow-e2", className)}
    >
      {header ?
        (
          <header className="flex items-center gap-2.5">
            <TickerChip symbol={symbol} />
            <span className="grid">
              <b className="text-[16px] font-semibold">
                {buying ? "Bought" : "Sold"} {formatMoney(total)} of {name}
              </b>
              <span className="text-label-sm text-g-500">
                {`${by}, ${when.charAt(0).toLowerCase()}${when.slice(1)}`}
              </span>
            </span>
          </header>
        ) :
        null}
      <OrderPreview>
        <OrderPreviewRow label={buying ? "Shares bought" : "Shares sold"}>{formatShareCount(shares)}</OrderPreviewRow>
        <OrderPreviewRow label="Price">{formatMoney(price)} a share</OrderPreviewRow>
        <OrderPreviewRow label={buying ? "You paid" : "You got"}>{formatMoney(total)}</OrderPreviewRow>
      </OrderPreview>
      {txUrl === undefined
        ? null
        : <OutcomeLink href={txUrl}>View on BaseScan</OutcomeLink>}
    </section>
  )
}

export interface TradeFillProps {
  readonly side: "buy" | "sell"
  /** What was paid or received, in dollars. */
  readonly total: number
  readonly shares: number
  /** The price it filled at, for one share. */
  readonly price: number
  /** The transaction on the network's explorer (BaseScan), for the link under the facts. */
  readonly txUrl?: string
  readonly className?: string
}

/**
 * `TradeFill`'s frame while its receipt is read, the same height, so the card doesn't grow when the facts arrive.
 * `withTx` keeps the link's line too.
 */
export function TradeFillSkeleton(
  { withTx = false, className }: { readonly withTx?: boolean; readonly className?: string }
) {
  return (
    <div data-slot="trade-fill" aria-busy className={cn("grid gap-1.5", className)}>
      <div className="grid grid-cols-3 gap-3 rounded-[10px] px-3 py-2.5 surface-well">
        {["Paid", "Shares", "Price"].map((label) => (
          <div key={label} className="grid content-start gap-0.5">
            <span className="text-caption text-g-500">{label}</span>
            {/* The value's own line, held by an invisible figure, so the height is the filled one's to the pixel. */}
            <span className="relative text-[13.5px] font-semibold">
              <span className="invisible">$0.00</span>
              <SkeletonBlock className="absolute inset-y-[3px] left-0 w-16" />
            </span>
          </div>
        ))}
      </div>
      {withTx
        ? <OutcomeLink aria-hidden className="invisible justify-self-center">View on BaseScan</OutcomeLink>
        : null}
    </div>
  )
}

/**
 * What a filled trade moved, compact for a card or a row: paid or got, shares and the price they make, side by side on
 * a recessed panel, then the transaction on Base, centred.
 */
export function TradeFill({ side, total, shares, price, txUrl, className }: TradeFillProps) {
  const facts = [
    { label: side === "buy" ? "Paid" : "Got", value: formatMoney(total) },
    { label: side === "buy" ? "Shares bought" : "Shares sold", value: formatShareCount(shares) },
    { label: "Price", value: `${formatMoney(price)} a share` }
  ]

  return (
    <div data-slot="trade-fill" className={cn("grid gap-1.5", className)}>
      <dl className="grid grid-cols-3 gap-3 rounded-[10px] px-3 py-2.5 surface-well">
        {facts.map((fact) => (
          <div key={fact.label} className="grid content-start gap-0.5">
            <dt className="text-caption text-g-500">{fact.label}</dt>
            <dd className="text-[13.5px] font-semibold tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {txUrl === undefined
        ? null
        : <OutcomeLink href={txUrl} className="justify-self-center">View on BaseScan</OutcomeLink>}
    </div>
  )
}
