import type { TriggerData } from "@bluechip/domain/automations/Run"
import type { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { Automations } from "../Automations.ts"
import { FireAutomation } from "../FireAutomation.ts"

/**
 * The watcher of `schedule` automations: every `automations` runner claims the ones due (`next_run_at`, `SKIP LOCKED`,
 * moved to their next time as they're claimed) rather than one runner scanning them all, and starts a fire for each
 * scheduled time (its window, so a time fires once).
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
        const due = yield* automations.claimDue(now, { userId: options.userId })
        // A tick with nothing due leaves no trace (`BluechipTracer` drops it).
        if (due.length === 0) yield* Effect.annotateCurrentSpan("bluechip.idle", true)
        for (const row of due) {
          const at = row.nextRunAt!
          const trigger: TriggerData = {
            summary: "Its scheduled time came.",
            symbol: null,
            price: null,
            newsItemId: null
          }
          yield* FireAutomation.execute(
            { automationId: row.id, windowKey: `schedule:${DateTime.formatIso(at)}`, trigger },
            { discard: true }
          ).pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))
        }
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
