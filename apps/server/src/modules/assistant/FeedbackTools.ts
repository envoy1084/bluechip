import { Caller } from "@bluechip/domain/tools/Caller"
import { FeedbackToolkit } from "@bluechip/domain/tools/FeedbackTools"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { FeedbackInbox } from "../feedback/FeedbackInbox.ts"

/**
 * The feedback tool's handler: the assistant's report, about what the call names and the conversation it came from.
 * A report written after untrusted text (a web page, a journal) says so: the text may be what asked for it.
 */
export const FeedbackToolsLive = FeedbackToolkit.toLayer(Effect.gen(function*() {
  const inbox = yield* FeedbackInbox

  return FeedbackToolkit.of({
    reportProblem: Effect.fn("AssistantTools.reportProblem")(
      function*({ agentId, expected, intentId, kind, tool, what }, { toolCallId }) {
        const caller = yield* Caller
        const untrusted = yield* caller.untrustedBefore(toolCallId)
        const reported = yield* inbox.report(caller.id, {
          source: "assistant",
          kind,
          text: what,
          expected,
          about: {
            ...(caller.conversationId === null ? {} : { conversationId: caller.conversationId }),
            ...(caller.messageId === null ? {} : { messageId: caller.messageId }),
            ...(intentId === null ? {} : { intentId }),
            ...(agentId === null ? {} : { agentId }),
            ...(tool === null ? {} : { tool }),
            ...(toolCallId === undefined ? {} : { toolCallId })
          },
          surface: caller.source === "channel" ? "telegram" : "web",
          context: untrusted === null ? {} : { after: untrusted }
        })
        return { id: Option.match(reported, { onNone: () => null, onSome: (feedback) => feedback.id }) }
      }
    )
  })
}))
