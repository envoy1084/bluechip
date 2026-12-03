// Feedback as the console words it: who told it, what it is, and where the team stands with it.
import type { Feedback, FeedbackKind, FeedbackSource, FeedbackStatus } from "@bluechip/domain/feedback/Feedback"

export const SOURCE_LABELS: Readonly<Record<FeedbackSource, string>> = {
  user: "A user",
  assistant: "The assistant",
  automatic: "bluechip"
}

export const KIND_LABELS: Readonly<Record<FeedbackKind, string>> = {
  broken: "Something broke",
  wrong: "Looks wrong",
  confusing: "Confusing",
  missing: "Missing",
  idea: "An idea",
  praise: "Praise",
  other: "Something else"
}

export const STATUS_LABELS: Readonly<Record<FeedbackStatus, string>> = {
  new: "New",
  seen: "Seen",
  resolved: "Resolved"
}

/**
 * What a piece of feedback was about, as short lines: the page, the conversation and answer, the trade, agent or
 * automation, the tool and its call, and what bluechip knew (the release, the model, the failure, the replay).
 */
export const aboutLines = (feedback: Feedback): ReadonlyArray<readonly [label: string, value: string]> => {
  const { about, context } = feedback
  const lines: Array<readonly [string, string]> = []
  const add = (label: string, value: string | undefined | null) => {
    if (value !== undefined && value !== null && value !== "") lines.push([label, value])
  }
  add("Page", feedback.path)
  add("Conversation", about.conversationId)
  add("Answer", about.messageId)
  add("Trade", about.intentId ?? about.tradeId)
  add("Agent", about.agentId)
  add("Automation", about.automationId)
  add("Tool", about.toolCallId === undefined ? about.tool : `${about.tool ?? "a tool"}, call ${about.toolCallId}`)
  add("Model", context["model"])
  add("Failure", context["error"])
  add("After", context["after"] === undefined ? undefined : `untrusted text (${context["after"]})`)
  add("Replay", context["replaySession"])
  add("Trace", context["traceId"])
  add("Release", context["release"])
  return lines
}
