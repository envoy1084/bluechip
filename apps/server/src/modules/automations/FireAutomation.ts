import { jitterSeconds } from "@bluechip/domain/automations/Jitter"
import { TriggerData } from "@bluechip/domain/automations/Run"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as DurableClock from "effect/workflow/DurableClock"
import * as Workflow from "effect/workflow/Workflow"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { inGroup } from "../../platform/engine/ShardGroups.ts"
import { AutomationRunner } from "./AutomationRunner.ts"

/**
 * One fire of an automation: keyed by the automation and its window, so a window fires once however often a watcher
 * starts it, across restarts too. Its one step runs the fire; a step cut short by a restart runs again and finishes
 * the run it started.
 */
export const FireAutomation = Workflow.make("FireAutomation", {
  payload: { automationId: Schema.String, windowKey: Schema.String, trigger: TriggerData },
  idempotencyKey: ({ automationId, windowKey }) => `${automationId}:${windowKey}`
}).annotate(...inGroup("automations"))

export const FireAutomationLive = FireAutomation.toLayer(
  Effect.fnUntraced(function*({ automationId, trigger, windowKey }) {
    const runner = yield* AutomationRunner
    // Runs due at one moment (the open, the hour) spread over the window instead of all at once.
    const jitter = jitterSeconds(
      automationId,
      windowKey,
      yield* Config.Int("AUTOMATION_JITTER_SECONDS").pipe(
        Config.withDefault(120),
        Effect.orDie
      )
    )
    if (jitter > 0) yield* DurableClock.sleep({ name: "jitter", duration: Duration.seconds(jitter) })
    yield* Activity.make({
      name: "fire",
      execute: runner.fire(automationId, windowKey, trigger)
    })
  }, measuredWorkflow("FireAutomation"))
)
