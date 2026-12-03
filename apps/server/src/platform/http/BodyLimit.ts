// How large a request's body may be: 256 KiB, more than any of the API's payloads, raised only for the routes that
// need it (the web app's telemetry batches). A body declared larger is refused with 413 before anything reads it; one
// sent without its length is cut off at the limit while it is read.
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { count, HttpRefused } from "../telemetry/Metrics.ts"
import { OTLP_MAX_BYTES } from "../telemetry/TelemetryProxy.ts"

/** The largest body a request may carry, unless its route raises it. */
export const BODY_LIMIT_BYTES = 256 * 1024

/** The routes allowed more, by path prefix: OTLP batches from the browser (`TelemetryProxy`). */
const RAISED: ReadonlyArray<readonly [prefix: string, bytes: number]> = [["/api/sync/", OTLP_MAX_BYTES]]

/** The largest body a request to `path` may carry. */
export const bodyLimitOf = (path: string): number =>
  RAISED.find(([prefix]) => path.startsWith(prefix))?.[1] ?? BODY_LIMIT_BYTES

/** A request whose body is over its limit. */
export const tooLarge = HttpServerResponse.jsonUnsafe(
  { _tag: "PayloadTooLarge", message: "The request is too large." },
  { status: 413 }
)

/** The limit, for every route: refuses a declared length over it, and caps reading at it. */
export const BodyLimitMiddleware = HttpRouter.middleware(
  (httpEffect) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const limit = bodyLimitOf(new URL(request.url, "http://local").pathname)
      const length = Number(request.headers["content-length"] ?? "0")
      if (!Number.isFinite(length) || length > limit) {
        yield* count(HttpRefused, { reason: "body_too_large" })
        return tooLarge
      }
      return yield* httpEffect.pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)))
    }),
  { global: true }
)
