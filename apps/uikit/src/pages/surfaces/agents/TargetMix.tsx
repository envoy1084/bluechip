// A rebalancer's target mix (`features/agents/components/spec/TargetMixBar.tsx`): one bar of each stock's share in the
// series colors with cash in grey, then each share beside its chip.
import { CASH_SYMBOL, TickerChip } from "@bluechip/ui/bluechip/ticker-chip"

/** One part of a target mix: a stock, or cash, and its share in whole percents. */
export interface MixPart {
  readonly symbol: string
  readonly percent: number
}

/** The example rebalancer's target mix: its stocks, then cash. */
const KEEL_MIX: ReadonlyArray<MixPart> = [
  { symbol: "NVDA", percent: 30 },
  { symbol: "AAPL", percent: 30 },
  { symbol: "TSLA", percent: 30 },
  { symbol: CASH_SYMBOL, percent: 10 }
]

const colorOf = (part: MixPart, index: number) =>
  part.symbol === CASH_SYMBOL ? "var(--color-series-cash)" : `var(--color-series-${(index % 8) + 1})`

/** The mix as a bar over each share. */
export function TargetMix({ parts = KEEL_MIX }: { readonly parts?: ReadonlyArray<MixPart> }) {
  return (
    <div className="grid gap-2">
      <span className="text-label-sm font-semibold text-g-500">Target mix</span>
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-g-100">
        {parts.map((part, index) => (
          <i
            key={part.symbol}
            className="block min-w-0"
            style={{ flexGrow: part.percent, background: colorOf(part, index) }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {parts.map((part, index) => (
          <span key={part.symbol} className="inline-flex items-center gap-1.5 text-[13.5px]">
            <i aria-hidden className="size-2.5 rounded-full" style={{ background: colorOf(part, index) }} />
            <TickerChip symbol={part.symbol} size="sm" />
            <b className="font-semibold tabular-nums">{part.percent}%</b>
          </span>
        ))}
      </div>
    </div>
  )
}
