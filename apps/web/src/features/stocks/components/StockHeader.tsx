import type { Stock } from "@bluechip/domain/market/Market"
import { Price } from "@bluechip/ui/bluechip/price-change"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { bpsPercent, priceDollars } from "../../../lib/amounts.ts"
import { SessionNote } from "./SessionNote.tsx"

/**
 * Who the stock is, its market price and daily move. Chainlink's price, which trades are checked against, is in the
 * trade box (`PriceCheck`).
 */
export function StockHeader({ stock }: Readonly<{ stock: Stock }>) {
  const { price } = stock

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-4">
        <TickerChip symbol={stock.symbol} size="lg" />
        <div className="grid min-w-0 gap-0.5">
          {price === null ?
            <b className="text-title-1 font-semibold text-g-500">No price right now</b> :
            (
              <Price
                price={priceDollars(price.price)}
                {...(stock.change24h === null ? {} : { change: bpsPercent(stock.change24h) })}
                size="xl"
                className="max-sm:[&_[data-slot=price-value]]:text-[36px]"
              />
            )}
          {price === null ? null : (
            <span className="text-label-sm text-g-500 empty:hidden">
              <SessionNote price={price} showPaused={false} onlyQuiet />
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
