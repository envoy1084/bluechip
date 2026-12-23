// The stocks an agent may trade (`apps/web/src/components/fields/StockField.tsx`), each a toggle.
import { TickerToggle } from "@bluechip/ui/bluechip/ticker-chip"
import { useId, useState } from "react"
import { STOCKS } from "./examples.ts"

/** The stocks it may trade, each a toggle; a problem shows under them. */
export function StockField(
  { initial, problem }: { readonly initial: ReadonlyArray<string>; readonly problem?: string }
) {
  const id = useId()
  const [picked, setPicked] = useState<ReadonlyArray<string>>(initial)

  return (
    <div className="grid gap-1.5">
      <span id={id} className="text-[13.5px] font-medium text-g-700">Can trade</span>
      <fieldset aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {STOCKS.map((stock) => (
          <TickerToggle
            key={stock.symbol}
            symbol={stock.symbol}
            name={stock.name}
            pressed={picked.includes(stock.symbol)}
            onPressedChange={(pressed) =>
              setPicked((now) => pressed ? [...now, stock.symbol] : now.filter((symbol) => symbol !== stock.symbol))}
          />
        ))}
      </fieldset>
      {problem === undefined ? null : <p className="text-label-sm font-medium text-loss">{problem}</p>}
    </div>
  )
}
