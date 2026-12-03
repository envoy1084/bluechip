/**
 * Feedback: what went wrong, was confusing or missing (or went well), told by a user from the app or a chat, by the
 * assistant when a tool let it down, or by bluechip itself when a tool call failed unexpectedly. Each carries what it
 * was about (a trade, an agent, a conversation) and where it was seen, so it can be followed up without asking again.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Surface } from "../assistant/Conversation.ts"
import {
  AgentId,
  AutomationId,
  ConversationId,
  FeedbackId,
  IntentId,
  MessageId,
  RequestId,
  TradeId,
  UserId
} from "../Ids.ts"

/**
 * Who told it: the user, the assistant (its `reportProblem` tool) or bluechip itself (a tool call that failed
 * unexpectedly, a turn the model couldn't finish).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackSource = Schema.Literals(["user", "assistant", "automatic"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FeedbackSource = typeof FeedbackSource.Type

/**
 * What it is: something broke, a result looked wrong, something was confusing, something is missing, an idea,
 * praise, or something else.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackKind = Schema.Literals(["broken", "wrong", "confusing", "missing", "idea", "praise", "other"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FeedbackKind = typeof FeedbackKind.Type

/**
 * A thumb on one of the assistant's answers.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackRating = Schema.Literals(["up", "down"])

/**
 * Where bluechip's team stands with it: not looked at, seen, or dealt with.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackStatus = Schema.Literals(["new", "seen", "resolved"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FeedbackStatus = typeof FeedbackStatus.Type

/**
 * Words in feedback: trimmed, up to 2,000 characters.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackText = Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(2000))

/**
 * What the feedback is about, each optional: a conversation or one of its answers, a trade, an agent, an automation,
 * or a tool call.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackAbout = Schema.Struct({
  conversationId: Schema.optionalKey(ConversationId),
  messageId: Schema.optionalKey(MessageId),
  intentId: Schema.optionalKey(IntentId),
  tradeId: Schema.optionalKey(TradeId),
  agentId: Schema.optionalKey(AgentId),
  automationId: Schema.optionalKey(AutomationId),
  tool: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(64))),
  toolCallId: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(128)))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FeedbackAbout = typeof FeedbackAbout.Type

/**
 * What a user sends from the app: `requestId` makes a repeat the same feedback; `path` is the page it was sent from.
 * A thumbs-up needs no words; anything else does.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const FeedbackInput = Schema.Struct({
  requestId: RequestId,
  kind: FeedbackKind,
  rating: Schema.NullOr(FeedbackRating),
  text: Schema.NullOr(FeedbackText),
  about: FeedbackAbout,
  path: Schema.NullOr(Schema.String.check(Schema.isMaxLength(300)))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type FeedbackInput = typeof FeedbackInput.Type

/**
 * A piece of feedback as stored: who told it and how, what it says, what it is about, where it was seen, what bluechip
 * knew when it arrived (`context`: the release, the trace, the replay session, the model, the failure), and where
 * bluechip's team stands with it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Feedback extends Schema.Class<Feedback>("@bluechip/domain/feedback/Feedback/Feedback")({
  id: FeedbackId,
  userId: UserId,
  source: FeedbackSource,
  kind: FeedbackKind,
  rating: Schema.NullOr(FeedbackRating),
  text: Schema.NullOr(Schema.String),
  expected: Schema.NullOr(Schema.String),
  about: FeedbackAbout,
  surface: Schema.NullOr(Surface),
  path: Schema.NullOr(Schema.String),
  context: Schema.Record(Schema.String, Schema.String),
  status: FeedbackStatus,
  createdAt: Schema.DateTimeUtc
}) {}

/**
 * Whether feedback needs words: everything but a thumbs-up does.
 *
 * **Example** (A thumbs-up and a report)
 *
 * ```ts import.meta.vitest
 * import { needsWords } from "@bluechip/domain/feedback/Feedback"
 *
 * needsWords({ kind: "praise", rating: "up" }) // => false
 * needsWords({ kind: "broken", rating: null }) // => true
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.0
 */
export const needsWords = (feedback: { readonly kind: FeedbackKind; readonly rating: "up" | "down" | null }) =>
  !(feedback.kind === "praise" && feedback.rating === "up")
