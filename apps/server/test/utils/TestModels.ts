// The assistant's models when a test is about what happens around a turn (its switch, its plan's turns), not what it
// says: every turn is answered "Noted.", and every side task (a title, notes, a summary) with one JSON object that
// decodes as each of them.
import * as LanguageModel from "effect/ai/LanguageModel"
import type * as Response from "effect/ai/Response"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { AssistantModels } from "../../src/modules/assistant/AssistantModels.ts"

const usage = {
  inputTokens: { uncached: 100, total: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 10 }
}

const model = Layer.effect(
  LanguageModel.LanguageModel,
  LanguageModel.make({
    generateText: () =>
      Effect.succeed(
        [
          { type: "text", text: JSON.stringify({ title: "A test", memories: [], summary: "A test." }) },
          { type: "finish", reason: "stop", usage }
        ] satisfies Array<Response.PartEncoded>
      ),
    streamText: () =>
      Stream.fromIterable(
        [
          { type: "response-metadata", id: "msg_test", modelId: "test" },
          { type: "text-start", id: "text_test" },
          { type: "text-delta", id: "text_test", delta: "Noted." },
          { type: "text-end", id: "text_test" },
          { type: "finish", reason: "stop", usage }
        ] satisfies Array<Response.StreamPartEncoded>
      )
  })
)

/** The assistant on a model that answers every turn "Noted.". */
export const TestModels = Layer.succeed(
  AssistantModels,
  AssistantModels.make({ conversation: { id: "test", layer: model }, small: { id: "test", layer: model } })
)
