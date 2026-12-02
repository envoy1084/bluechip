// Idempotent writes: a mutating request carrying an `Idempotency-Key` header is answered once. Its reply is kept in
// Valkey for 24 hours with a hash of the request, so a retry (a lost response, a double tap) gets the same reply and
// the work isn't done twice. The same key with another body is refused (422), and one whose first request is still
// running waits for nothing: it is refused (409) and retried by the client. Keys are the caller's own (by session, or
// address without one). A reply that streams isn't kept. With Valkey down, requests go through unkept: the features
// that move money also refuse a repeated `requestId` themselves.
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { createHash } from "node:crypto"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"
import { bodyLimitOf, tooLarge } from "./BodyLimit.ts"
import { Callers } from "./Caller.ts"

/** How long a reply is kept: a day. */
export const IDEMPOTENCY_SECONDS = 24 * 60 * 60

const Kept = Schema.Union([
  Schema.Struct({ state: Schema.Literal("running"), hash: Schema.String }),
  Schema.Struct({
    state: Schema.Literal("done"),
    hash: Schema.String,
    status: Schema.Int,
    contentType: Schema.String,
    body: Schema.String
  })
])

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"])

const refusal = (status: 409 | 422, message: string) =>
  HttpServerResponse.jsonUnsafe({ _tag: "IdempotencyConflict", message }, { status })

/** The middleware, for every route. */
export const IdempotencyMiddleware = HttpRouter.middleware(
  (httpEffect) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const key = request.headers["idempotency-key"]
      if (!MUTATING.has(request.method) || key === undefined || key === "") return yield* httpEffect

      const redis = yield* Redis.Redis
      const caller = (yield* Callers).claimed(request)
      const slot = `${VALKEY_PREFIX}idempotency:${caller.session ?? caller.address}:${key}`
      // Read before the request is signed in, so never past its limit, whichever middleware runs first.
      const limit = bodyLimitOf(new URL(request.url, "http://local").pathname)
      const read = yield* request.text.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
        Effect.option
      )
      if (Option.isNone(read)) return tooLarge
      const body = read.value
      const hash = createHash("sha256").update(`${request.method} ${request.url}\n${body}`).digest("hex")
      const codec = Schema.fromJsonString(Kept)
      const encode = Schema.encodeEffect(codec)

      const claimed = yield* redis.send<string | null>(
        "SET",
        slot,
        yield* encode({ state: "running", hash }).pipe(Effect.orDie),
        "NX",
        "EX",
        String(IDEMPOTENCY_SECONDS)
      ).pipe(Effect.option)
      // Valkey down: the request goes through as if it had no key.
      if (claimed._tag === "None") return yield* httpEffect

      if (claimed.value === null) {
        const raw = yield* redis.send<string | null>("GET", slot).pipe(Effect.orElseSucceed(() => null))
        const kept = raw === null ? undefined : yield* Schema.decodeUnknownEffect(codec)(raw).pipe(
          Effect.orElseSucceed(() => undefined)
        )
        if (kept === undefined) return yield* httpEffect
        if (kept.hash !== hash) return refusal(422, "This Idempotency-Key was used for another request.")
        if (kept.state === "running") {
          return refusal(409, "The first request with this Idempotency-Key is still running.")
        }
        return HttpServerResponse.uint8Array(Buffer.from(kept.body, "base64"), {
          status: kept.status,
          contentType: kept.contentType,
          headers: { "idempotent-replayed": "true" }
        })
      }

      const response = yield* httpEffect.pipe(
        Effect.onError(() => redis.send("DEL", slot).pipe(Effect.ignore))
      )
      const reply = response.body._tag === "Uint8Array"
        ? { contentType: response.body.contentType, bytes: response.body.body }
        : response.body._tag === "Empty"
        ? { contentType: "application/octet-stream", bytes: new Uint8Array() }
        : undefined
      if (reply === undefined) {
        yield* redis.send("DEL", slot).pipe(Effect.ignore)
        return response
      }
      const done = yield* encode({
        state: "done",
        hash,
        status: response.status,
        contentType: reply.contentType,
        body: Buffer.from(reply.bytes).toString("base64")
      }).pipe(Effect.orDie)
      yield* redis.send("SET", slot, done, "EX", String(IDEMPOTENCY_SECONDS)).pipe(Effect.ignore)
      return response
    }),
  { global: true }
)
