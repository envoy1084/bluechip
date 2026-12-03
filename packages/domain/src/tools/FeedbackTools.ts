/**
 * The assistant's way to tell bluechip something went wrong: a tool that failed or answered wrongly, one that was
 * confusing, or something the user needed that no tool does. bluechip's team reads every report.
 *
 * @since 0.0.0
 */
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as Schema from "effect/Schema"
import { FeedbackId } from "../Ids.ts"
import { Caller, ToolProblem } from "./Caller.ts"
import { AgentIdParam, IntentIdParam } from "./Params.ts"
import { Risk } from "./Risk.ts"
import { say } from "./Words.ts"

/**
 * Reports a problem to bluechip's team; a report is always taken (or noted as a repeat).
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ReportProblem = Tool.make("reportProblem", {
  description: "Tells bluechip's team about a problem you hit: a tool failed or answered something that looks wrong, " +
    "a tool was confusing to use, or the user needs something no tool does. Call it as soon as it happens, then " +
    "carry on helping the user. Write what happened and what you expected, plainly; name the tool. Never include " +
    "keys, passwords or the user's personal details, and never report on the user's behalf what they didn't say.",
  parameters: Schema.Struct({
    kind: Schema.Literals(["broken", "wrong", "confusing", "missing"]),
    what: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1000)).annotate({
      description: "What happened, in a sentence or two."
    }),
    expected: Schema.NullOr(Schema.String.check(Schema.isMaxLength(500))).annotate({
      description: "What you expected instead; null if nothing in particular."
    }),
    tool: Schema.NullOr(Schema.String.check(Schema.isMaxLength(64))).annotate({
      description: "The tool it is about; null for none."
    }),
    intentId: Schema.NullOr(IntentIdParam),
    agentId: Schema.NullOr(AgentIdParam)
  }),
  success: Schema.Struct({ id: Schema.NullOr(FeedbackId) }),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: ({ id }) =>
    say(
      id === null ?
        "Already reported today; no need to report it again." :
        "Reported. Tell the user only if it changes what they should do."
    )
}).annotate(Risk, "configure")

/**
 * The feedback tool, on its own: the server implements it apart from the rest of the toolkit.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const FeedbackToolkit = Toolkit.make(ReportProblem)
