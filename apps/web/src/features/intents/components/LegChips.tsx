import type { Leg } from "@bluechip/domain/intents/Intent"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"

/** The stock a trade moves, or a switch's two, from one to the other: one trade, both stocks. */
export function LegChips(
  { leg, size, className }: Readonly<{ leg: Leg; size: "sm" | "md"; className?: string }>
) {
  if (leg.side !== "switch") return <TickerChip symbol={leg.symbol} size={size} className={className} />

  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      <TickerChip symbol={leg.symbol} size={size} />
      <Icon name="arrow-right" size={12} className="text-g-400" aria-hidden />
      <TickerChip symbol={leg.to} size={size} />
    </span>
  )
}
