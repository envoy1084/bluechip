// The global switches in words for the console.
import { StockSymbol } from "@bluechip/domain/market/Market"
import type { Switch, SwitchName } from "@bluechip/domain/plans/Switches"
import * as Schema from "effect/Schema"

/** Each switch's name, in the table's order. */
export const SWITCH_LABELS: ReadonlyArray<{ readonly name: SwitchName; readonly label: string }> = [
  { name: "trading", label: "Trading" },
  { name: "sponsorship", label: "Sponsored gas" },
  { name: "automations", label: "Automations" },
  { name: "assistant", label: "Assistant" },
  { name: "telegram", label: "Telegram bot" }
]

/** What a switch that's off stops: everything it covers, or the stocks it names ("Trading in NVDA, TSLA"). */
export const switchScope = (current: Pick<Switch, "name" | "on" | "stocks">): string | null => {
  if (current.on) return null
  return current.name === "trading" && current.stocks.length > 0 ? `Only ${current.stocks.join(", ")}` : "Everything"
}

/**
 * The stocks typed for trading's switch, as their symbols ("nvda, tsla" is NVDA and TSLA), checked by the domain's
 * `StockSymbol`: the symbols, or why one won't do.
 */
export const typedStocks = (
  typed: string
): { readonly _tag: "Stocks"; readonly stocks: ReadonlyArray<StockSymbol> } | {
  readonly _tag: "Problem"
  readonly problem: string
} => {
  const symbols = typed.split(",").map((stock) => stock.trim().toUpperCase()).filter((stock) => stock !== "")
  const unknown = symbols.find((symbol) => !Schema.is(StockSymbol)(symbol))
  return unknown === undefined ?
    { _tag: "Stocks", stocks: symbols.filter(Schema.is(StockSymbol)) } :
    { _tag: "Problem", problem: `bluechip doesn't trade ${unknown}. Use symbols like NVDA, TSLA.` }
}
