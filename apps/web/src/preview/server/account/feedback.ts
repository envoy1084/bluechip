// Feedback as the server takes it: words where they're needed, one feedback per request id.
import { BluechipApi } from "@bluechip/domain/Api"
import { InvalidRequest } from "@bluechip/domain/Errors"
import { needsWords } from "@bluechip/domain/feedback/Feedback"
import type { FeedbackId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { giveFeedback } from "../../world/feedback.ts"

export const FeedbackHandlers = HttpApiBuilder.group(
  BluechipApi,
  "feedback",
  Effect.fn(function*(handlers) {
    const requestIds = new Map<string, FeedbackId>()

    return handlers.handleAll({
      give: ({ payload }) =>
        payload.text === null && needsWords(payload) ?
          Effect.fail(new InvalidRequest({ field: "text", problem: "missing" })) :
          Effect.sync(() => giveFeedback(payload, requestIds))
    })
  })
)
