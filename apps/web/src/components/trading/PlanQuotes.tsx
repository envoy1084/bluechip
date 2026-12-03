import type { Leg } from "@bluechip/domain/intents/Intent"
import type { Quote, StockSymbol } from "@bluechip/domain/market/Market"
import { FeeRow } from "@bluechip/ui/bluechip/fee-row"
import { OrderPreview } from "@bluechip/ui/bluechip/order-preview"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { shareCount, usdcDollars } from "../../lib/amounts.ts"
import type { FeeLine } from "../../lib/feeWords.ts"

const usdc = (units: bigint) => formatMoney(usdcDollars(units))
const shares = (units: bigint) => formatShareCount(shareCount(units))

/** What one trade of the plan does at its quote: "about 1.47 shares" for a buy, "about $125.34" for a sale. */
const outcomeOf = (leg: Leg, quote: Quote): string =>
  leg.side === "buy" ?
    `${usdc(quote.usdc)} for about ${shares(quote.shares)}` :
    `${shares(quote.shares)} for about ${usdc(quote.usdc)}`

/**
 * The trades of a plan sent in one operation, each with what it does at its quote, sales first as they're sent, and
 * the one fee the operation pays: the list a plan's single Face ID approves.
 */
export function PlanQuotes(
  { trades, fee, nameOf }: Readonly<{
    trades: ReadonlyArray<{ readonly leg: Leg; readonly quote: Quote }>
    fee: FeeLine | null
    nameOf: (symbol: StockSymbol) => string
  }>
) {
  const ordered = [
    ...trades.filter(({ leg }) => leg.side !== "buy"),
    ...trades.filter(({ leg }) => leg.side === "buy")
  ]

  return (
    <div className="grid gap-3">
      <ul className="grid divide-y divide-ink/5 rounded-md bg-g-50 px-3.5">
        {ordered.map(({ leg, quote }) => (
          <li key={leg.symbol} className="flex items-center gap-3 py-2.5">
            <TickerChip symbol={leg.symbol} size="sm" />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <b className="text-label font-semibold">{leg.side === "buy" ? "Buy" : "Sell"} {nameOf(leg.symbol)}</b>
              <span className="text-label-sm text-g-500 tabular-nums">{outcomeOf(leg, quote)}</span>
            </div>
          </li>
        ))}
      </ul>
      {fee === null ? null : (
        <OrderPreview>
          <FeeRow state={fee.state} rate={fee.rate} {...(fee.amount === undefined ? {} : { amount: fee.amount })} />
        </OrderPreview>
      )}
    </div>
  )
}
