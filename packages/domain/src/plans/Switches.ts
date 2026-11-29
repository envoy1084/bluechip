/**
 * The global switches: an admin can stop trading (everywhere, or for some stocks), sponsored gas, automations, the
 * assistant or a chat platform's bot at once, with a reason. A switched-off feature refuses with `Paused`, never
 * half-runs.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AdminId } from "../Ids.ts"
import { StockSymbol } from "../market/Market.ts"

/**
 * What a switch stops: every trade, sponsored gas, automation runs, the assistant, or the Telegram bot.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const SwitchName = Schema.Literals(["trading", "sponsorship", "automations", "assistant", "telegram"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type SwitchName = typeof SwitchName.Type

/**
 * A switch as it stands: on (the feature runs), or off with the reason and who turned it off. `trading` can be off for
 * some stocks only (`stocks`; empty is every stock).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Switch extends Schema.Class<Switch>("@bluechip/domain/plans/Switches/Switch")({
  name: SwitchName,
  on: Schema.Boolean,
  stocks: Schema.Array(StockSymbol),
  reason: Schema.NullOr(Schema.String),
  changedBy: Schema.NullOr(AdminId),
  changedAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}

/**
 * Whether `current` stops work on `stocks`: a switch that's on stops nothing; one that's off stops everything, or,
 * when it names stocks (`trading`), only work on one of them, and work that names none.
 *
 * **Example** (Trading off for NVDA only)
 *
 * ```ts import.meta.vitest
 * import { stops, Switch } from "@bluechip/domain/plans/Switches"
 *
 * const off = new Switch({
 *   name: "trading",
 *   on: false,
 *   stocks: ["NVDA"],
 *   reason: "Halted",
 *   changedBy: null,
 *   changedAt: null
 * })
 * stops(off, ["AAPL"]) // => false
 * stops(off, ["NVDA", "AAPL"]) // => true
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.0
 */
export const stops = (current: Switch, stocks: ReadonlyArray<StockSymbol>): boolean =>
  !current.on &&
  (current.stocks.length === 0 || stocks.length === 0 || stocks.some((stock) => current.stocks.includes(stock)))
