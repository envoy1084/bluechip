import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { GasBilling } from "./GasBilling.ts"

/** Every hour: Alchemy's bill for the sponsored operations of the last few days, beside bluechip's costs. */
export const GasBillingCron = measuredCron({
  name: "gas.billing",
  cron: Cron.parseUnsafe("20 * * * *"),
  execute: GasBilling.use((billing) => billing.reconcile).pipe(Effect.asVoid),
  skipIfOlderThan: Duration.minutes(30)
})
