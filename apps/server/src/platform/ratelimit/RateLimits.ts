// Rate limits by class (`research/v1/10-limits-and-plans.md`), as fixed windows in Valkey shared by every `api`
// process (Effect's `RateLimiter` over its Redis store). A request past its class's limit is refused with `429` and
// `Retry-After`. With Valkey down, reads go through (with a warning) and everything else is refused: an outage of the
// cache never lets a burst of trades through unchecked. `/api/rpc` and `/api/sync/*` limit themselves, on the same
// store; Telegram's outgoing messages consume `telegram` where they are sent.
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as RateLimiter from "effect/persistence/RateLimiter"
import * as Schema from "effect/Schema"
import { Callers } from "../http/Caller.ts"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"

/** A rate class: what a request is, for its limit. */
export const RateClass = Schema.Literals(["auth", "read", "write", "trade", "assistant", "events", "telegram"])

export type RateClass = typeof RateClass.Type

/** Each class's limit per subject per minute (the `standard` plan's), and what the subject is. */
export const LIMITS: Readonly<Record<RateClass, { readonly perMinute: number; readonly by: "address" | "caller" }>> = {
  auth: { perMinute: 10, by: "address" },
  read: { perMinute: 300, by: "caller" },
  write: { perMinute: 60, by: "caller" },
  trade: { perMinute: 20, by: "caller" },
  assistant: { perMinute: 10, by: "caller" },
  // Opening the live stream; the cap on streams open at once comes with the stream's gateway.
  events: { perMinute: 10, by: "caller" },
  telegram: { perMinute: 25 * 60, by: "address" }
}

/**
 * The class of a request to the API, or none for what isn't limited here (health, the RPC and telemetry proxies,
 * Telegram's webhook): sign-in (an admin's too) and recovery's passkey steps are `auth`; your trades, withdrawals and approvals
 * `trade`; a message to the assistant `assistant`; the live stream `events`; other reads `read`, other writes `write`.
 */
export const classOf = (method: string, path: string): RateClass | undefined => {
  if (!path.startsWith("/api/")) return undefined
  const route = path.slice("/api".length)
  if (route === "/rpc" || route.startsWith("/sync/") || route.startsWith("/telegram/")) return undefined
  if (route.startsWith("/auth/") || route.startsWith("/recovery/") || route.startsWith("/admin/auth/")) return "auth"
  if (method === "GET" || method === "HEAD") return route === "/events" ? "events" : "read"
  if (
    route.startsWith("/trades") || route.startsWith("/withdrawals") || route === "/intents" ||
    /^\/intents\/[^/]+\/approve$/.test(route) || route.startsWith("/intents/requests/")
  ) return "trade"
  if (route === "/assistant/conversations") return "assistant"
  return "write"
}

/** A request past its class's limit, or one refused because the limits can't be checked. */
export class RateLimited extends Schema.TaggedError<RateLimited>("@bluechip/server/RateLimits/RateLimited")(
  "RateLimited",
  { class: RateClass, retryAfterSeconds: Schema.Int, unavailable: Schema.Boolean }
) {}

/**
 * Consumes one of `subject`'s requests of `rateClass`: fails `RateLimited` past the limit, and when the store can't
 * be reached for anything but reads.
 */
export const consume = Effect.fnUntraced(function*(rateClass: RateClass, subject: string) {
  const limiter = yield* RateLimiter.RateLimiter
  const limit = LIMITS[rateClass]
  return yield* limiter.consume({
    key: `${rateClass}:${subject}`,
    limit: limit.perMinute,
    window: "1 minute",
    algorithm: "fixed-window"
  }).pipe(
    Effect.asVoid,
    Effect.catchTag("RateLimiterError", (error) => {
      if (error.reason._tag === "RateLimitExceeded") {
        return Effect.fail(
          new RateLimited({
            class: rateClass,
            retryAfterSeconds: Math.max(1, Math.ceil(Duration.toSeconds(error.reason.retryAfter))),
            unavailable: false
          })
        )
      }
      return rateClass === "read"
        ? Effect.logWarning("Rate limits unavailable: a read went through unlimited", error)
        : Effect.fail(new RateLimited({ class: rateClass, retryAfterSeconds: 60, unavailable: true }))
    })
  )
})

/** The shared limiter on Valkey (needs `Redis`). */
export const RateLimiterLive = RateLimiter.layer.pipe(
  Layer.provide(RateLimiter.layerStoreRedis({ prefix: `${VALKEY_PREFIX}rate:` }))
)

/** The API's limits, per request, before anything else runs. */
export const RateLimitMiddleware = HttpRouter.middleware(
  (httpEffect) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const rateClass = classOf(request.method, new URL(request.url, "http://local").pathname)
      if (rateClass === undefined) return yield* httpEffect

      // A made-up cookie is no session: a request without a live one is limited by its address.
      const callers = yield* Callers
      const caller = LIMITS[rateClass].by === "address" ? callers.claimed(request) : yield* callers.verified(request)
      const subject = LIMITS[rateClass].by === "address" ? caller.address : caller.session ?? caller.address
      return yield* consume(rateClass, subject).pipe(
        Effect.andThen(httpEffect),
        Effect.catchTag("RateLimited", (refused) =>
          Effect.succeed(HttpServerResponse.jsonUnsafe(
            {
              _tag: "RateLimited",
              class: refused.class,
              message: refused.unavailable ? "Try again in a minute." : "Too many requests: try again shortly."
            },
            { status: 429, headers: { "retry-after": String(refused.retryAfterSeconds) } }
          )))
      )
    }),
  { global: true }
)
