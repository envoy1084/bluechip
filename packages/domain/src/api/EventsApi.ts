/**
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { TooManyStreams } from "../Errors.ts"
import { LiveEvent } from "../Events.ts"
import { EventId } from "../Ids.ts"

/**
 * `GET /api/events`: the signed-in user's live event stream (Server-Sent Events, one JSON `LiveEvent` per message).
 * Reconnecting with `after` (the last `Changed` event's id) starts with a `Resync` of what was missed; at most 10
 * streams a user are open at once (`TooManyStreams`).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class EventsApi extends HttpApiGroup.make("events").add(
  HttpApiEndpoint.get("watch", "/events", {
    query: { after: Schema.optionalKey(EventId) },
    success: HttpApiSchema.StreamSse({ data: LiveEvent, keepAlive: "15 seconds" }),
    error: TooManyStreams
  })
).middleware(Authentication) {}
