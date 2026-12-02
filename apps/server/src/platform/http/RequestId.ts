import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { EventContext } from "../eventlog/EventContext.ts"
import { Callers } from "./Caller.ts"

/**
 * Every request gets an id (the caller's `x-request-id` or a new UUID), echoed in the response header and attached to
 * every log line written while handling it. The id is also set on the request, so handlers read it from there, and is
 * the work its events and audit entries belong to (`EventContext`, with the caller's client).
 */
export const RequestIdMiddleware = HttpRouter.middleware(
  (httpEffect) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const callers = yield* Callers
      const requestId = request.headers["x-request-id"] ?? crypto.randomUUID()
      const response = yield* httpEffect.pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          request.modify({ headers: { ...request.headers, "x-request-id": requestId } })
        ),
        Effect.provideService(EventContext, {
          requestId,
          correlationId: requestId,
          causationId: null,
          client: { address: callers.claimed(request).address, userAgent: request.headers["user-agent"] ?? "" }
        }),
        Effect.annotateLogs("requestId", requestId)
      )
      return HttpServerResponse.setHeader(response, "x-request-id", requestId)
    }),
  { global: true }
)
