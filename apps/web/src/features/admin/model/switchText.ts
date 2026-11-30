// The global switches in words for the console.
import type { Switch, SwitchName } from "@bluechip/domain/plans/Switches"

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
