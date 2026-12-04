// The `api` role: HTTP for browsers and Telegram, every request through the shared middlewares (its id, CORS and the
// origin check, telemetry, body size, rate limits, idempotent writes): health, the API under `/api` (passkey auth included), its
// OpenAPI document and docs page outside production, the web app's telemetry route (`/api/sync/*`) and Telegram's webhook. A cluster client
// only: it sends to entities and hosts none.
import { BluechipApi } from "@bluechip/domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import * as Layer from "effect/Layer"
import { AppConfig } from "../config/AppConfig.ts"
import { AccountHandlers } from "../modules/accounts/http.ts"
import { ActivityHandlers } from "../modules/activity/http.ts"
import { AdminAuthenticationLive } from "../modules/admin/AdminAuth.ts"
import { AdminAuthHandlers } from "../modules/admin/authHttp.ts"
import { AdminHandlers } from "../modules/admin/http.ts"
import { AgentsHandlers } from "../modules/agents/http.ts"
import { AssistantHandlers } from "../modules/assistant/http.ts"
import { AuditHandlers } from "../modules/audit/http.ts"
import { AuthenticationLive, RecoveryAuthenticationLive } from "../modules/auth/Authentication.ts"
import { AuthHandlers } from "../modules/auth/http.ts"
import { AutomationsHandlers } from "../modules/automations/http.ts"
import { BillingHandlers } from "../modules/billing/http.ts"
import { BotInteractionsLive, ChatHandlerLive } from "../modules/channels/BotHandlers.ts"
import { ChannelsHandlers } from "../modules/channels/http.ts"
import { TelegramLive } from "../modules/channels/telegram/Telegram.ts"
import { DevHandlers } from "../modules/dev/http.ts"
import { EventsHandlers } from "../modules/events/http.ts"
import { ExportsHandlers } from "../modules/exports/http.ts"
import { FaucetHandlers } from "../modules/faucet/http.ts"
import { FeedbackHandlers } from "../modules/feedback/http.ts"
import { TransfersHandlers } from "../modules/funding/http.ts"
import { GasHandlers } from "../modules/gas/http.ts"
import { IntentsHandlers } from "../modules/intents/http.ts"
import { MarketHandlers } from "../modules/market/http.ts"
import { ArtRoutes } from "../modules/names/ArtRoutes.ts"
import { AvatarRoutes } from "../modules/names/AvatarRoutes.ts"
import { NamesHandlers, PublicHandlers } from "../modules/names/http.ts"
import { ShareRoutes } from "../modules/names/ShareRoutes.ts"
import { WellKnownRoutes } from "../modules/names/WellKnownRoutes.ts"
import { NotificationsHandlers } from "../modules/notifications/http.ts"
import { PerformanceHandlers } from "../modules/performance/http.ts"
import { PlansHandlers } from "../modules/plans/http.ts"
import { PoliciesHandlers } from "../modules/policies/http.ts"
import { PortfolioHandlers } from "../modules/portfolio/http.ts"
import { PushHandlers } from "../modules/push/http.ts"
import { RecoveryApiHandlers } from "../modules/recovery/http.ts"
import { RpcBodyLimitLive, RpcHandlers } from "../modules/rpc/http.ts"
import { SystemHandlers } from "../modules/system/http.ts"
import { TradesHandlers } from "../modules/trading/http.ts"
import { BodyLimitMiddleware } from "../platform/http/BodyLimit.ts"
import { ContractCheckLive, DefectReportingLive, MalformedIdsLive } from "../platform/http/Contract.ts"
import { CorsMiddleware } from "../platform/http/Cors.ts"
import { HealthRoutes } from "../platform/http/Health.ts"
import { IdempotencyMiddleware } from "../platform/http/Idempotency.ts"
import { OriginCheckMiddleware } from "../platform/http/OriginCheck.ts"
import { RequestIdMiddleware } from "../platform/http/RequestId.ts"
import { RequestTelemetryMiddleware } from "../platform/http/RequestTelemetry.ts"
import { RateLimitMiddleware } from "../platform/ratelimit/RateLimits.ts"
import { TelemetryProxyRoutes } from "../platform/telemetry/TelemetryProxy.ts"

/** Every group's handlers with the contract middleware; tests serve these in memory. */
const ApiHandlers = Layer.mergeAll(
  SystemHandlers,
  EventsHandlers,
  AuthHandlers,
  AccountHandlers,
  RecoveryApiHandlers,
  MarketHandlers,
  PortfolioHandlers,
  PerformanceHandlers,
  TransfersHandlers,
  BillingHandlers,
  TradesHandlers,
  GasHandlers,
  NamesHandlers,
  PublicHandlers,
  PoliciesHandlers,
  AgentsHandlers,
  IntentsHandlers,
  AutomationsHandlers,
  ActivityHandlers,
  AuditHandlers,
  AssistantHandlers,
  NotificationsHandlers,
  PushHandlers,
  ChannelsHandlers,
  FaucetHandlers,
  DevHandlers,
  RpcHandlers,
  PlansHandlers,
  ExportsHandlers,
  FeedbackHandlers,
  AdminAuthHandlers,
  AdminHandlers
)
  .pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        ContractCheckLive,
        DefectReportingLive,
        MalformedIdsLive,
        RpcBodyLimitLive,
        AuthenticationLive,
        RecoveryAuthenticationLive,
        AdminAuthenticationLive
      )
    )
  )

// `/api/*`; outside production, the OpenAPI document at `/api/openapi.json` and its docs page at `/api/docs`, which
// would only map the API for anyone probing it.
const Endpoints = Layer.unwrap(Effect.gen(function*() {
  const config = yield* AppConfig
  if (config.env === "production") return HttpApiBuilder.layer(BluechipApi)
  return Layer.mergeAll(
    HttpApiBuilder.layer(BluechipApi, { openapiPath: "/api/openapi.json" }),
    HttpApiScalar.layer(BluechipApi, { path: "/api/docs" })
  )
})).pipe(Layer.provide(ApiHandlers))

/** The chat platforms' updates (Telegram's webhook, or polling in development) and what answers them. */
const ChatLive = TelegramLive.pipe(Layer.provideMerge(Layer.merge(ChatHandlerLive, BotInteractionsLive)))

/** Every route and middleware the `api` role serves. */
export const ApiRoutes = Layer.mergeAll(
  HealthRoutes,
  Endpoints,
  TelemetryProxyRoutes,
  ArtRoutes,
  AvatarRoutes,
  ShareRoutes,
  WellKnownRoutes,
  ChatLive,
  RequestIdMiddleware,
  CorsMiddleware,
  OriginCheckMiddleware,
  RequestTelemetryMiddleware,
  BodyLimitMiddleware,
  RateLimitMiddleware,
  IdempotencyMiddleware
)
