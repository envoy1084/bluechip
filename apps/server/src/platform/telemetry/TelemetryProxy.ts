import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { constTrue } from "effect/Function"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpMiddleware from "effect/http/HttpMiddleware"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as RateLimiter from "effect/persistence/RateLimiter"
import { gunzipSync } from "node:zlib"
import { Callers } from "../http/Caller.ts"
import { count, HttpRefused } from "./Metrics.ts"
import { stampJson, stampProtobuf } from "./OtlpStamp.ts"
import { axiomHeaders } from "./Telemetry.ts"
import { TelemetryConfig } from "./TelemetryConfig.ts"

/** The most an OTLP batch may weigh as sent: a browser's is a few kilobytes. */
export const OTLP_MAX_BYTES = 1024 * 1024

// The most a gzipped batch may weigh once unzipped: a small body may inflate a thousandfold.
const OTLP_MAX_UNZIPPED_BYTES = 4 * OTLP_MAX_BYTES

// Requests a minute per address: the OTLP exporters send a batch per signal every few seconds.
const OTLP_PER_MINUTE = 240

const RETURNED_HEADERS = ["content-type", "cache-control", "retry-after"]

const tooMany = HttpServerResponse.empty({ status: 429, headers: { "retry-after": "60" } })

/**
 * An OTLP body as Axiom takes it: unzipped when `gzip`, refused (`tooLarge`) when it would unzip past `maxBytes`,
 * `invalid` when it isn't gzip.
 */
export const unzipOtlp = (
  body: Uint8Array,
  gzip: boolean,
  maxBytes: number
): Uint8Array | "tooLarge" | "invalid" => {
  if (!gzip) return body
  try {
    return gunzipSync(body, { maxOutputLength: maxBytes })
  } catch (error) {
    return error instanceof RangeError ? "tooLarge" : "invalid"
  }
}

/**
 * The web app's own traces, logs and metrics, through the server, so the browser holds no Axiom token. The paths are
 * short and neutral (`POST /api/sync/{t,l,m}` for traces, logs and metrics), since ad blockers drop requests to ones
 * that look like telemetry. Not traced or logged per request.
 *
 * OTLP (`application/json` or `application/x-protobuf`, gzip or not), each resource given `deployment.environment`
 * and `network` when it lacks them, forwarded uncompressed to Axiom's dataset for the signal with the server's ingest
 * token. Only for a signed-in browser: `401` without a live session. `204` (accepted, dropped) when Axiom is off, `415`
 * for another content type, `400` for a body that doesn't decode, `413` over 1 MiB (or 4 MiB unzipped) and `429` past
 * 240 a minute per address.
 */
export const TelemetryProxyRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const config = yield* TelemetryConfig
  const router = yield* HttpRouter.HttpRouter
  const limiter = yield* RateLimiter.RateLimiter
  const callers = yield* Callers
  // No span or trace headers of its own: the route isn't traced either.
  const upstream = (yield* HttpClient.HttpClient).pipe(
    HttpClient.transformResponse(Effect.provideService(HttpClient.TracerDisabledWhen, constTrue))
  )

  const within = (address: string, key: string, limit: number) =>
    limiter.consume({ key: `${key}:${address}`, limit, window: "1 minute" }).pipe(
      Effect.match({ onFailure: () => false, onSuccess: () => true })
    )

  const readBody = (request: HttpServerRequest.HttpServerRequest, limit: number) => {
    const length = Number(request.headers["content-length"] ?? "0")
    if (!Number.isFinite(length) || length > limit) return Effect.succeed(undefined)
    return request.arrayBuffer.pipe(
      Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
      Effect.map((body) => new Uint8Array(body)),
      Effect.orElseSucceed(() => undefined)
    )
  }

  const respond = (outbound: HttpClientRequest.HttpClientRequest) =>
    upstream.execute(HttpClientRequest.setHeader(outbound, "accept-encoding", "identity")).pipe(
      Effect.flatMap((response) =>
        Effect.map(response.arrayBuffer, (body) => {
          const headers: Record<string, string> = {}
          for (const name of RETURNED_HEADERS) {
            const value = response.headers[name]
            if (value !== undefined && name !== "content-type") headers[name] = value
          }
          return body.byteLength === 0
            ? HttpServerResponse.empty({ status: response.status, headers })
            : HttpServerResponse.uint8Array(new Uint8Array(body), {
              status: response.status,
              headers,
              ...(response.headers["content-type"] === undefined
                ? {}
                : { contentType: response.headers["content-type"] })
            })
        })
      ),
      Effect.timeout("15 seconds"),
      Effect.catchTags({
        TimeoutError: () => Effect.succeed(HttpServerResponse.empty({ status: 504 })),
        HttpClientError: () => Effect.succeed(HttpServerResponse.empty({ status: 502 }))
      })
    )

  const otlp = Effect.fnUntraced(function*(signal: "traces" | "logs" | "metrics") {
    const request = yield* HttpServerRequest.HttpServerRequest
    const axiom = config.axiom
    if (axiom === undefined) return HttpServerResponse.empty({ status: 204 })
    const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase()
    if (contentType !== "application/json" && contentType !== "application/x-protobuf") {
      return HttpServerResponse.empty({ status: 415 })
    }
    // Limited before the session is looked up, so made-up cookies cost the database nothing past the limit.
    if (!(yield* within(callers.claimed(request).address, "otlp", OTLP_PER_MINUTE))) return tooMany
    if ((yield* callers.verified(request)).session === null) return HttpServerResponse.empty({ status: 401 })

    const body = yield* readBody(request, OTLP_MAX_BYTES)
    if (body === undefined) return HttpServerResponse.empty({ status: 413 })
    const raw = unzipOtlp(body, request.headers["content-encoding"] === "gzip", OTLP_MAX_UNZIPPED_BYTES)
    if (raw === "invalid") return HttpServerResponse.empty({ status: 400 })
    if (raw === "tooLarge") {
      yield* count(HttpRefused, { reason: "unzipped_too_large" })
      return HttpServerResponse.empty({ status: 413 })
    }
    const stamps = { "deployment.environment": config.environment, network: config.network }
    const stamped = yield* Effect.try(() =>
      contentType === "application/json"
        ? new TextEncoder().encode(stampJson(new TextDecoder().decode(raw), stamps))
        : stampProtobuf(raw, stamps)
    ).pipe(Effect.option)
    if (Option.isNone(stamped)) return HttpServerResponse.empty({ status: 400 })

    return yield* respond(
      HttpClientRequest.post(`${axiom.url}/v1/${signal}`).pipe(
        HttpClientRequest.setHeaders(axiomHeaders(axiom, signal)),
        HttpClientRequest.bodyUint8Array(stamped.value, contentType)
      )
    )
  }, HttpMiddleware.withLoggerDisabled)

  for (const signal of ["traces", "logs", "metrics"] as const) {
    yield* router.add("POST", `/api/sync/${signal[0]}`, otlp(signal))
  }
}))
