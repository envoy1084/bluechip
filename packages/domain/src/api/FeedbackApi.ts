/**
 * Feedback from the app: what you saw go wrong, found confusing or missing, an idea, or a thumb on an answer.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import { Authentication } from "../Auth.ts"
import { Conflict, InvalidRequest } from "../Errors.ts"
import { Feedback, FeedbackInput } from "../feedback/Feedback.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class FeedbackApi extends HttpApiGroup.make("feedback").add(
  HttpApiEndpoint.post("give", "/feedback", {
    payload: FeedbackInput,
    success: Feedback,
    /**
     * `InvalidRequest`: words missing where they're needed (`text`). `Conflict` (`tooMuchFeedback`): more than a day's
     * worth from one account.
     */
    error: [InvalidRequest, Conflict]
  })
).middleware(Authentication) {}
