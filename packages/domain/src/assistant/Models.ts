/**
 * Which of the assistant's models answers a turn: the small one (quick, and Free's) or the standard one (Plus's and
 * Pro's). A paid plan's people may choose the small one for a message, or as their default.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"

/**
 * The assistant's models, by tier: `small` (Haiku) or `standard` (Sonnet).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const AssistantModel = Schema.Literals(["small", "standard"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type AssistantModel = typeof AssistantModel.Type

/**
 * The model a turn runs on: what was chosen (for the message, else the person's default), within what the plan gives.
 * The small model is every plan's; the standard one only a plan that gives it.
 *
 * **Example** (Choosing on each plan)
 *
 * ```ts import.meta.vitest
 * import { turnModel } from "@bluechip/domain/assistant/Models"
 *
 * turnModel("standard", "small") // => "small"
 * turnModel("standard", null) // => "standard"
 * turnModel("small", "standard") // => "small"
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const turnModel = (plan: AssistantModel, chosen: AssistantModel | null): AssistantModel =>
  plan === "small" ? "small" : chosen ?? plan
