/**
 * Automations: saved, changed, paused and removed, and each run, fired or skipped.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AutomationId, AutomationRunId, IntentId } from "../Ids.ts"

/**
 * Why a run was skipped: a condition didn't hold, the plan's runs for the day are used, bluechip switched
 * automations off, or the agent it runs for is paused.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const SkipReason = Schema.Literals(["condition", "limit", "switch", "agentPaused"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type SkipReason = typeof SkipReason.Type

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const AutomationEvents = {
  AutomationSaved: { automationId: AutomationId, created: Schema.Boolean },
  AutomationPaused: { automationId: AutomationId, by: Schema.Literals(["owner", "agentExpired", "system"]) },
  AutomationRemoved: { automationId: AutomationId },
  AutomationRan: { automationId: AutomationId, runId: AutomationRunId, intents: Schema.Array(IntentId) },
  AutomationSkipped: { automationId: AutomationId, runId: AutomationRunId, reason: SkipReason }
}
