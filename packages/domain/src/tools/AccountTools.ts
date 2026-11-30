/**
 * Read tools over how the user's trades go out and what their plan allows: an intent's route (every venue compared,
 * the one chosen and why), the gas setting with what's left of the month's sponsored gas, and each limit with what's
 * used and when it resets.
 *
 * @since 0.0.0
 */
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as Schema from "effect/Schema"
import { GasSetting } from "../gas/GasSetting.ts"
import { PlanUsage } from "../plans/Usage.ts"
import { netOf, RoutePlan } from "../trading/Route.ts"
import { Caller, ToolProblem } from "./Caller.ts"
import { IntentIdParam } from "./Params.ts"
import { Risk } from "./Risk.ts"
import { say } from "./Words.ts"

const CHOICES = {
  mostAfterGas: "it brings the most after gas",
  singlePoolWithinBp: "it's the single pool and nothing beat it by a basis point",
  onlyCandidate: "it was the only one quoted"
} as const

const MODES = {
  sponsoredFirst: "sponsored while the month's budget lasts, then paid in USDC",
  usdcOnly: "always paid in USDC",
  sponsoredOnly: "sponsored only: trades wait when the budget is spent"
} as const

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const GetIntentRoute = Tool.make("getIntentRoute", {
  description:
    "How one of the user's trades was routed: every venue the planner compared (the exchange's pool, paths through " +
    "WETH or cbBTC, splits, Kyber, 0x), what each would bring after gas, the one chosen and why, and the least it " +
    "accepts.",
  parameters: Schema.Struct({ intentId: IntentIdParam }),
  success: RoutePlan,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (plan) =>
    say([
      `Sent through ${plan.route.legs.map((leg) => `${leg.venue} (${leg.path.join(" to ")})`).join(" and ")}, because ${
        CHOICES[plan.choice]
      }; it accepts at least ${plan.route.minOut} out of ${plan.route.quotedOut} quoted.`,
      ...plan.candidates.map((candidate) =>
        candidate.rejected === null
          ? `${candidate.legs.map((leg) => leg.venue).join(" and ")}: ${netOf(candidate)} after gas`
          : `${candidate.legs.map((leg) => leg.venue).join(" and ")}: not considered (${candidate.rejected})`
      )
    ])
}).annotate(Risk, "read")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const GetGasSetting = Tool.make("getGasSetting", {
  description:
    "How the user's trades pay for gas (their gas setting), and how much of the month's sponsored gas is used.",
  success: GasSetting,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (setting) =>
    say([
      `Gas: ${MODES[setting.mode]}.`,
      `Sponsored this month: $${setting.sponsored.usedUsd.toFixed(2)} of $${setting.sponsored.limitUsd.toFixed(2)}.`
    ])
}).annotate(Risk, "read")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const GetLimits = Tool.make("getLimits", {
  description:
    "The user's plan and its limits: agents, automations and their runs, agent trades, sponsored gas, the assistant, " +
    "exports; each with what's used and when it resets.",
  success: PlanUsage,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (usage) =>
    say([
      `Plan: ${usage.plan}.`,
      ...usage.meters.map((meter) =>
        `${meter.meter}: ${meter.used}${
          meter.limit === null ? "" : ` of ${meter.limit}`
        }, resets ${meter.resetsAt.toString()}`
      )
    ])
}).annotate(Risk, "read")

/**
 * The account tools, on their own: the server implements them apart from the rest of the toolkit.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const AccountToolkit = Toolkit.make(GetIntentRoute, GetGasSetting, GetLimits)
