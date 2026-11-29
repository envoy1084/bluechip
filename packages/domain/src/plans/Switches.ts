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
