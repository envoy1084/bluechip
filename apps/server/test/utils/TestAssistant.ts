// Conversations with the assistant as the web app has them: runs over the typed client, read to their last event.
import type { Card } from "@bluechip/domain/assistant/Card"
import type { Conversation } from "@bluechip/domain/assistant/Conversation"
import type { AssistantModel } from "@bluechip/domain/assistant/Models"
import { CARD_EVENT, CardEvent } from "@bluechip/domain/assistant/RunEvents"
import { type AgentId, type ConversationId, RunId } from "@bluechip/domain/Ids"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { randomUUID } from "node:crypto"
import type { TestUser } from "./TestUsers.ts"

/** A run as the client saw it: its id, every event, and the cards among them. */
export interface RunEvents {
  readonly runId: RunId
  readonly events: ReadonlyArray<AgUiSchema.Event>
  readonly cards: ReadonlyArray<Card>
}

export class TestAssistant extends Context.Service<TestAssistant, {
  /** `POST /api/assistant/conversations`. */
  readonly start: (user: TestUser, agentId?: AgentId) => Effect.Effect<Conversation>
  /** `POST /api/assistant/run` with `text` as the new message (and the model picked for it), read to the end. */
  readonly ask: (
    user: TestUser,
    conversationId: ConversationId,
    text: string,
    options?: { readonly model?: AssistantModel }
  ) => Effect.Effect<RunEvents>
  /**
   * `POST /api/assistant/run`, stopped with `POST /api/assistant/runs/:id/cancel` at the first event `stopAt` matches,
   * then read to the end.
   */
  readonly stop: (
    user: TestUser,
    conversationId: ConversationId,
    text: string,
    stopAt: (event: AgUiSchema.Event) => boolean
  ) => Effect.Effect<RunEvents>
}>()("@bluechip/server/test/TestAssistant") {
  static readonly layer = Layer.sync(TestAssistant, () => {
    const cardsOf = (events: ReadonlyArray<AgUiSchema.Event>): ReadonlyArray<Card> =>
      events.flatMap((event) =>
        event.type === "CUSTOM" && event.name === CARD_EVENT ?
          [Schema.decodeUnknownSync(Schema.toCodecJson(CardEvent.fields.value))(event.value).card] :
          []
      )

    const read = Effect.fnUntraced(function*(
      user: TestUser,
      conversationId: ConversationId,
      text: string,
      stopAt: ((event: AgUiSchema.Event) => boolean) | undefined,
      model?: AssistantModel
    ) {
      const runId = RunId.make(randomUUID())
      const response = yield* user.client.assistant.run({
        payload: {
          threadId: conversationId,
          runId,
          messages: [{ id: randomUUID(), role: "user", content: text }],
          tools: [],
          context: [],
          ...(model === undefined ? {} : { forwardedProps: { model } })
        }
      })
      let stopped = false
      const events = Array.from(
        yield* response.body.pipe(
          Stream.tap((event) => {
            if (stopAt === undefined || stopped || !stopAt(event)) return Effect.void
            stopped = true
            return user.client.assistant.cancel({ params: { id: runId } })
          }),
          Stream.runCollect
        )
      )
      return { runId, events, cards: cardsOf(events) }
    }, Effect.orDie)

    return {
      start: (user, agentId) =>
        Effect.orDie(user.client.assistant.startConversation({ payload: { agentId: agentId ?? null } })),
      ask: (user, conversationId, text, options) => read(user, conversationId, text, undefined, options?.model),
      stop: (user, conversationId, text, stopAt) => read(user, conversationId, text, stopAt)
    }
  })
}
