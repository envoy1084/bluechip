/**
 * What bluechip counts: each meter, the unit its quantities are in, and the entitlement that limits it. A usage event
 * is one metered fact (a sponsored operation, an automation run, a model call), with its own id so a replayed step is
 * counted once.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import type { EntitlementKey } from "./Entitlements.ts"

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Meter = Schema.Literals([
  "gas.sponsoredUsd",
  "gas.usdcUsd",
  "automations.runs",
  "intents.agent",
  "sessions.installs",
  "assistant.usd",
  "assistant.usdMonth",
  "exports"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Meter = typeof Meter.Type

/**
 * Each meter's unit and the entitlement that limits it (`null`: counted, not limited, as gas the user pays in USDC).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const METERS: Readonly<
  Record<Meter, { readonly unit: "usd" | "count"; readonly limit: EntitlementKey | null }>
> = {
  "gas.sponsoredUsd": { unit: "usd", limit: "gas.sponsoredUsdPerMonth" },
  "gas.usdcUsd": { unit: "usd", limit: null },
  "automations.runs": { unit: "count", limit: "automations.runsPerDay" },
  "intents.agent": { unit: "count", limit: "intents.agentPerDay" },
  "sessions.installs": { unit: "count", limit: "sessions.installsPerMonth" },
  "assistant.usd": { unit: "usd", limit: "assistant.usdPerDay" },
  "assistant.usdMonth": { unit: "usd", limit: "assistant.usdPerMonth" },
  exports: { unit: "count", limit: "exports.perMonth" }
}

/**
 * One meter as the usage page shows it: used and left this period (`null` left: no limit), and when it resets.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class MeterUsage extends Schema.Class<MeterUsage>("@bluechip/domain/plans/Meters/MeterUsage")({
  meter: Meter,
  used: Schema.Number,
  limit: Schema.NullOr(Schema.Number),
  resetsAt: Schema.DateTimeUtc
}) {}
