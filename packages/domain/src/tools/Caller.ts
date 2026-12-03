/**
 * Who a tool acts for, provided by each surface for every call (the web chat per run, later chat platforms and MCP
 * clients), and what a tool tells the model when it can't do what was asked.
 *
 * @since 0.0.0
 */
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import type { Card } from "../assistant/Card.ts"
import type { Address, ConversationId, MessageId, UserId } from "../Ids.ts"
import type { IntentSource } from "../intents/Intent.ts"

/**
 * Text from outside bluechip a turn has read, which could try to steer it: a web search's pages (`webSearch`) or an
 * agent's journal, which quotes news headlines and a model's answers about them (`journal`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type UntrustedSource = "webSearch" | "journal"

/**
 * The user a tool call acts for, the conversation its cards belong to (`null` outside a conversation) and the message it
 * answers (`null` outside one), and the source the intents it creates carry.
 *
 * `untrustedBefore` is the first text from outside bluechip the turn had read when the model made a tool call (`null`
 * when it had read none): an agent trade the assistant proposes after any waits for the user's approval, and a memory
 * it saves waits for the user's confirmation. A tool that reads such text tells the turn with `readUntrusted`. `made`
 * tells the turn of the cards a tool made, so a turn stopped before the tool's result arrived still shows them.
 *
 * @stability unstable
 * @category services
 * @since 0.0.0
 */
export class Caller extends Context.Service<Caller, {
  readonly id: UserId
  readonly account: Address
  readonly conversationId: ConversationId | null
  readonly messageId: MessageId | null
  readonly source: IntentSource
  readonly untrustedBefore: (toolCallId: string | undefined) => Effect.Effect<UntrustedSource | null>
  readonly readUntrusted: (source: UntrustedSource) => Effect.Effect<void>
  readonly made: (toolCallId: string, cards: ReadonlyArray<Card>) => Effect.Effect<void>
}>()("@bluechip/domain/tools/Caller") {}

/**
 * A tool's refusal, in words for the model: an agent that doesn't exist, a spec with problems, a trade that can't be
 * quoted. The model explains it; nothing happened.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class ToolProblem extends Schema.TaggedError<ToolProblem>("@bluechip/domain/tools/Caller/ToolProblem")(
  "ToolProblem",
  { problem: Schema.String }
) {}
