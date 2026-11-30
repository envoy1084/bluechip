import type { StockSymbol } from "@bluechip/domain/market/Market"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { cn } from "@bluechip/ui/lib/cn"

/** The stocks the agent may trade, one picked. */
export function StockChoice(
  { stocks, symbol, nameOf, onPick }: Readonly<{
    stocks: ReadonlyArray<StockSymbol>
    symbol: StockSymbol | null
    nameOf: (symbol: StockSymbol) => string
    onPick: (symbol: StockSymbol) => void
  }>
) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-[13.5px] font-semibold">Stock</legend>
      <div className="flex flex-wrap gap-1.5">
        {stocks.map((stock) => (
          <button
            key={stock}
            type="button"
            aria-pressed={symbol === stock}
            onClick={() => onPick(stock)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-[10px] py-1 pr-3 pl-1 text-[13.5px] font-medium shadow-[inset_0_0_0_1px_var(--color-g-200)] transition-[background,box-shadow] duration-fast ease-brand hover:bg-g-50",
              symbol === stock && "bg-blue-50 shadow-[inset_0_0_0_1.5px_var(--color-blue)] hover:bg-blue-50"
            )}
          >
            <TickerChip symbol={stock} size="sm" />
            {nameOf(stock)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
