import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import { replaySessionHeader } from "../../platform/http/RequestTelemetry.ts"
import { FeedbackInbox } from "./FeedbackInbox.ts"

// Feedback from the app, with the replay session the browser was recording, so what the user saw can be watched.
export const FeedbackHandlers = HttpApiBuilder.group(
  BluechipApi,
  "feedback",
  Effect.fn(function*(handlers) {
    const inbox = yield* FeedbackInbox
    return handlers.handleAll({
      give: Effect.fn(function*({ payload }) {
        const user = yield* CurrentUser
        const session = (yield* HttpServerRequest.HttpServerRequest).headers[replaySessionHeader]
        return yield* inbox.give(user.id, payload, {
          surface: "web",
          replaySession: session !== undefined && session.length <= 128 ? session : null
        })
      })
    })
  })
)
