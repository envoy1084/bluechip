// The `api` role: HTTP for browsers and Telegram, every request through the shared middlewares (its id, CORS and the
// origin check, telemetry, rate limits, idempotent writes). A cluster client only: it sends to entities and hosts
// none. The features' routes join `ApiRoutes` here as their phases rebuild them on this platform.
import * as Layer from "effect/Layer"
import { CorsMiddleware } from "../platform/http/Cors.ts"
import { HealthRoutes } from "../platform/http/Health.ts"
import { IdempotencyMiddleware } from "../platform/http/Idempotency.ts"
import { OriginCheckMiddleware } from "../platform/http/OriginCheck.ts"
import { RequestIdMiddleware } from "../platform/http/RequestId.ts"
import { RequestTelemetryMiddleware } from "../platform/http/RequestTelemetry.ts"
import { RateLimitMiddleware } from "../platform/ratelimit/RateLimits.ts"
import { TelemetryProxyRoutes } from "../platform/telemetry/TelemetryProxy.ts"

/** Every route and middleware the `api` role serves. */
export const ApiRoutes = Layer.mergeAll(
  HealthRoutes,
  TelemetryProxyRoutes,
  RequestIdMiddleware,
  CorsMiddleware,
  OriginCheckMiddleware,
  RequestTelemetryMiddleware,
  RateLimitMiddleware,
  IdempotencyMiddleware
)
