// The trade box's guard against a bad fill (`features/stocks/components/trade/PriceCheck.tsx`): "Checked against
// Chainlink's price", opening Chainlink's price now beside the market's and how far a trade may stray from it.
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Popover, PopoverContent, PopoverTrigger } from "@bluechip/ui/components/popover"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { type ExampleStock, gapOf } from "../money/examples.ts"

/** Chainlink's price: live, paused for the weekend, or not updating. */
export type ReferenceStatus = "live" | "paused" | "stale"

const STATUS: Readonly<Record<ReferenceStatus, { label: string; icon: IconName; tone: StatusTone }>> = {
  live: { label: "Live", icon: "check-circle", tone: "positive" },
  paused: { label: "Paused", icon: "pause", tone: "neutral" },
  stale: { label: "Not updating", icon: "warning", tone: "attention" }
}

export function PriceCheck({ stock, reference = "live" }: {
  readonly stock: ExampleStock
  readonly reference?: ReferenceStatus
}) {
  const status = STATUS[reference]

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
        <p className="text-title-3 font-semibold tabular-nums">{formatMoney(stock.chainlink)}</p>
        <p className="text-label-sm text-g-500 tabular-nums">
          {Math.abs(gapOf(stock)).toFixed(1)}% from the market price, updated{" "}
          {reference === "stale" ? "3 h ago" : "1 min ago"}
        </p>
        <p className="text-label-sm text-pretty text-g-600">
          Chainlink is an independent price feed on Base. When a trade's price is more than 1% worse than it (0.5% while
          prices are paused), the quote shows it in red before you sign.
        </p>
      </PopoverContent>
    </Popover>
  )
}
