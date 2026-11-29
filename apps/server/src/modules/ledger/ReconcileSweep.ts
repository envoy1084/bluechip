import * as Config from "effect/Config"
import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { Reconciliation } from "./Reconciliation.ts"

/**
 * Every account's balances against its ledger once a day (04:00 UTC), the safety net under the checks the chain's
 * events start (`ReconcileOnEvents`); a run more than an hour late is skipped. Off when `RECONCILE_ENABLED` (or
 * `SCHEDULES_ENABLED`, as in tests) is `false`.
 */
export const ReconcileSweep = Layer.unwrap(Effect.gen(function*() {
  const enabled = yield* Config.Boolean("RECONCILE_ENABLED").pipe(Config.withDefault(true))
  if (!enabled) return Layer.empty

  return measuredCron({
    name: "ledger.sweep",
    cron: Cron.parseUnsafe("0 4 * * *"),
    execute: Effect.gen(function*() {
      const reconciliation = yield* Reconciliation
      const { checked, skipped } = yield* reconciliation.check()
      yield* Effect.annotateCurrentSpan({ checked, skipped })
    }).pipe(Effect.withSpan("ReconcileSweep")),
    skipIfOlderThan: Duration.hours(1)
  })
}))
