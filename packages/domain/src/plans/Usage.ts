/**
 * A user's plan as they and support see it: the plan, every entitlement after overrides, the overrides in force, and
 * each meter used and left this period: the same numbers the checks use.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { EntitlementKey, EntitlementValue } from "./Entitlements.ts"
import { MeterUsage } from "./Meters.ts"
import { Override, PlanName } from "./Plan.ts"

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class PlanUsage extends Schema.Class<PlanUsage>("@bluechip/domain/plans/Usage/PlanUsage")({
  plan: PlanName,
  version: Schema.Int,
  entitlements: Schema.Record(EntitlementKey, EntitlementValue),
  overrides: Schema.Array(Override),
  meters: Schema.Array(MeterUsage)
}) {}
