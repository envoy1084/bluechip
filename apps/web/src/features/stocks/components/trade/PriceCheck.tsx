import type { PriceStatus, Stock } from "@bluechip/domain/market/Market"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Popover, PopoverContent, PopoverTrigger } from "@bluechip/ui/components/popover"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { formatMoney, formatRelative } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { priceDollars } from "../../../../lib/amounts.ts"
import { referenceGap } from "../ReferenceGap.tsx"

const STATUS: Readonly<Record<PriceStatus, { label: string; icon: IconName; tone: StatusTone }>> = {
  live: { label: "Live", icon: "check-circle", tone: "positive" },
  paused: { label: "Paused", icon: "pause", tone: "neutral" },
  stale: { label: "Not updating", icon: "warning", tone: "attention" }
}

/**
 * The trade's guard against a bad fill, where the trade is made: "Checked against Chainlink's price", opening what
 * that is, its price now beside the market's, and how far a trade may stray from it (1%, half that while prices are
 * paused, as `Trades` checks).
 */
export function PriceCheck({ stock }: Readonly<{ stock: Stock }>) {
  const { reference } = stock
  if (reference === null) return null
  const gap = referenceGap(stock)
  const status = STATUS[reference.status]

  return (
    <Popover>
      <PopoverTrigger className="inline-flex cursor-pointer items-center gap-1.5 justify-self-center rounded-sm text-label-sm text-g-600 underline-offset-2 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue">
        <Icon name="shield" size={14} className="text-g-400" />
        Checked against Chainlink's price
        <Icon name="info" size={14} className="text-g-400" />
      </PopoverTrigger>
      <PopoverContent side="top" className="grid w-[320px] gap-2.5 p-4">
        <div className="flex items-center justify-between gap-2">
          <b className="text-label font-semibold">Chainlink's price for {stock.name}</b>
          <StatusPill tone={status.tone} icon={status.icon}>{status.label}</StatusPill>
        </div>
        <p className="text-title-3 font-semibold tabular-nums">{formatMoney(priceDollars(reference.price))}</p>
        <p className="text-label-sm text-g-500 tabular-nums">
          {gap === null ? "" : `${Math.abs(gap).toFixed(1)}% from the market price, `}
          updated {formatRelative(DateTime.toDateUtc(reference.updatedAt)).toLowerCase()}
        </p>
        <p className="text-label-sm text-pretty text-g-600">
          Chainlink is an independent price feed on Base. A trade more than 1% worse than it doesn't go through (0.5%
          while prices are paused), so a thin pool can't fill you at a bad price.
        </p>
      </PopoverContent>
    </Popover>
  )
}
