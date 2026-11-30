// The stocks list's rows (`StockListRow.tsx`), a stock's header (`StockHeader.tsx`, `ReferenceGap.tsx`) and the
// paused-prices banner (`PricesPausedBanner.tsx`), as `features/stocks/` lays them out.
import { MarketStatus } from "@bluechip/ui/bluechip/market-status"
import { Price } from "@bluechip/ui/bluechip/price-change"
import { Sparkline } from "@bluechip/ui/bluechip/sparkline"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { StockRow } from "@bluechip/ui/bluechip/stock-row"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { Halftone } from "@bluechip/ui/motion/halftone"
import { dayOf, type ExampleStock, gapOf } from "../money/examples.ts"
import { MARKET_TIMES } from "./examples.ts"

/** Where the market is, for the examples: open, an extended session, or prices paused. */
export type Session = "open" | "extended" | "paused"

/** The market pill as the web app's `MarketPill` sets it for each session (`marketPillProps`). */
export function MarketPill({ session = "open" }: { readonly session?: Session }) {
  if (session === "paused") return <MarketStatus state="paused" resumesAt={MARKET_TIMES.resumesAt} />
  if (session === "extended") {
    return <MarketStatus state="extended" session="After hours" opensAt={MARKET_TIMES.opensAt} />
  }
  return <MarketStatus state="open" closesAt={MARKET_TIMES.closesAt} />
}

/** "Chainlink $152.04, 0.3% apart", only when the two are noticeably apart (over 0.1%). */
function ReferenceGap({ stock }: { readonly stock: ExampleStock }) {
  const gap = gapOf(stock)
  if (Math.abs(gap) <= 0.1) return null
  return (
    <span className="text-caption text-g-500 tabular-nums">
      Chainlink {formatMoney(stock.chainlink)}, {Math.abs(gap).toFixed(1)}% apart
    </span>
  )
}

/** One stock in the list: who it is, Chainlink's price when apart, its day, its price and change. */
export function StockListRow({ stock, noPrice = false }: { readonly stock: ExampleStock; readonly noPrice?: boolean }) {
  return (
    <StockRow
      symbol={stock.symbol}
      name={stock.name}
      size="md"
      detail={<ReferenceGap stock={stock} />}
      aside={<Sparkline values={dayOf(stock)} width={88} height={28} label="Past day" />}
      trailing={noPrice ?
        <span className="text-label-sm text-g-500">No price</span> :
        <Price price={stock.price} change={stock.change} size="sm" layout="stacked" />}
      className="py-[11px]"
      href="#screen"
    />
  )
}

/** A row of the list while it loads. */
export function StockRowSkeleton() {
  return (
    <div className="flex items-center gap-3.5 border-b border-g-100 px-4 py-[15px] last:border-b-0">
      <SkeletonBlock className="h-[30px] w-14 rounded-[7px]" />
      <SkeletonBlock className="h-4 flex-1" />
      <SkeletonBlock className="h-4 w-20" />
    </div>
  )
}

/** Chainlink's price: live, paused for the weekend, or not updating. */
export type ReferenceStatus = "live" | "paused" | "stale"

const REFERENCE_PILL: Readonly<Record<ReferenceStatus, { label: string; icon: IconName; tone: StatusTone }>> = {
  live: { label: "Live", icon: "check-circle", tone: "positive" },
  paused: { label: "Paused", icon: "pause", tone: "neutral" },
  stale: { label: "Not updating", icon: "warning", tone: "attention" }
}

/** Who the stock is, its market price and daily move, and the Chainlink price quotes are checked against. */
export function StockHeader({ stock, session = "open", reference = "live", quiet = false }: {
  readonly stock: ExampleStock
  readonly session?: Session
  readonly reference?: ReferenceStatus
  /** The last trade was a while ago: the free feed goes quiet overnight. */
  readonly quiet?: boolean
}) {
  const gap = gapOf(stock)
  const pill = REFERENCE_PILL[reference]

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-4">
        <TickerChip symbol={stock.symbol} size="lg" />
        <div className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
            {stock.name} on Base
            {quiet ?
              (
                <span className="inline-flex items-center gap-[5px] text-caption text-g-500">
                  <Icon name="moon" size={12} />Last trade 19:58
                </span>
              ) :
              null}
            <MarketPill session={session} />
          </span>
          <Price price={stock.price} change={stock.change} size="xl" />
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-label text-g-600">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Icon name="shield" size={14} className="text-g-400" />
          Chainlink {formatMoney(stock.chainlink)}, {Math.abs(gap).toFixed(1)}% apart, updated{" "}
          {reference === "stale" ? "3 h ago" : "1 min ago"}
        </span>
        <StatusPill tone={pill.tone} icon={pill.icon}>{pill.label}</StatusPill>
      </p>
    </div>
  )
}

/** While prices are paused: night clouds, when they move again, and that the tokens still trade. */
export function PricesPausedBanner() {
  return (
    <div className="relative h-[150px] overflow-hidden rounded-xl bg-[linear-gradient(180deg,#f3f4ff,#fff)] shadow-e1">
      <Halftone scene="clouds" className="absolute inset-0 size-full" />
      <output className="absolute right-4 bottom-3.5 left-4 grid max-w-[460px] gap-0.5 rounded-[12px] bg-white/88 px-3.5 py-2.5 shadow-e2 backdrop-blur-sm">
        <b className="text-body-sm font-semibold">Prices are paused for the holiday</b>
        <span className="text-label text-g-600">
          Stock tokens still trade, with no live price to compare against. Prices move again on Tue 1 Dec, 01:00.
        </span>
      </output>
    </div>
  )
}
