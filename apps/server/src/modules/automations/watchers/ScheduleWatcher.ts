import type { TriggerData } from "@bluechip/domain/automations/Run"
import type { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { AutomationsScheduleLag, record } from "../../../platform/telemetry/Metrics.ts"
import { type AutomationRow, Automations } from "../Automations.ts"
import { FireAutomation } from "../FireAutomation.ts"

// How many due schedules one claim takes.
const CLAIM_BATCH = 100

/**
 * The watcher of `schedule` automations: every `automations` runner claims the ones due (`next_run_at`, `SKIP LOCKED`)
 * rather than one runner scanning them all, and starts a fire for each scheduled time (its window, so a time fires
 * once) before the claim moves it to its next time.
 */
export class ScheduleWatcher extends Context.Service<ScheduleWatcher, {
  /** Fires every schedule due at `now`: everyone's (the watcher), or one user's. */
  readonly runDue: (now: DateTime.Utc, options?: { readonly userId?: UserId | undefined }) => Effect.Effect<void>
}>()("@bluechip/server/ScheduleWatcher") {
  static readonly layer = Layer.effect(
    ScheduleWatcher,
    Effect.gen(function*() {
      const automations = yield* Automations
      const engine = yield* WorkflowEngine.WorkflowEngine

      const runDue = Effect.fn("ScheduleWatcher.runDue")(function*(
        now: DateTime.Utc,
        options: { readonly userId?: UserId | undefined } = {}
      ) {
        const start = (row: AutomationRow) => {
          const at = row.nextRunAt!
          const trigger: TriggerData = {
            summary: "Its scheduled time came.",
            symbol: null,
            price: null,
            newsItemId: null
          }
          return FireAutomation.execute(
            { automationId: row.id, windowKey: `schedule:${DateTime.formatIso(at)}`, trigger },
            { discard: true }
          ).pipe(
            Effect.provideService(WorkflowEngine.WorkflowEngine, engine),
            Effect.andThen(
              record(
                AutomationsScheduleLag,
                Math.max(0, (DateTime.toEpochMillis(now) - DateTime.toEpochMillis(at)) / 1_000),
                {}
              )
            )
          )
        }

        // A full batch means more are due (the open, the hour): claimed again at once, not at the next tick.
        let claimed = 0
        for (;;) {
          const batch = yield* automations.claimDue(now, start, { userId: options.userId, limit: CLAIM_BATCH })
          claimed += batch.length
          if (batch.length < CLAIM_BATCH) break
        }
        // A tick with nothing due leaves no trace (`BluechipTracer` drops it).
        if (claimed === 0) yield* Effect.annotateCurrentSpan("bluechip.idle", true)
      })

      return ScheduleWatcher.of({ runDue })
    })
  )

  /** Every 10 seconds, on every runner that hosts it: the claims share the due schedules out. */
  static readonly watch = Layer.effectDiscard(Effect.gen(function*() {
    const watcher = yield* ScheduleWatcher
    yield* DateTime.now.pipe(
      Effect.flatMap((now) => watcher.runDue(now)),
      Effect.catchCause((cause) => Effect.logWarning("Schedule watcher failed", cause)),
      Effect.repeat(Schedule.spaced("10 seconds")),
      Effect.forkScoped
    )
  }))
}
