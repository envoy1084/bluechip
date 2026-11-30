import { BluechipApi } from "@bluechip/domain/Api"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import * as Layer from "effect/Layer"
import { AccountHandlers } from "./modules/accounts/http.ts"
import { ActivityHandlers } from "./modules/activity/http.ts"
import { AdminAuthenticationLive } from "./modules/admin/AdminAuth.ts"
import { AdminHandlers } from "./modules/admin/http.ts"
import { AgentsHandlers } from "./modules/agents/http.ts"
import { AssistantHandlers } from "./modules/assistant/http.ts"
import { AuditHandlers } from "./modules/audit/http.ts"
import { AuthenticationLive, RecoveryAuthenticationLive } from "./modules/auth/Authentication.ts"
import { AuthHandlers } from "./modules/auth/http.ts"
import { AutomationsHandlers } from "./modules/automations/http.ts"
import { ChannelsHandlers } from "./modules/channels/http.ts"
import { DevHandlers } from "./modules/dev/http.ts"
import { EventsHandlers } from "./modules/events/http.ts"
import { ExportsHandlers } from "./modules/exports/http.ts"
import { FaucetHandlers } from "./modules/faucet/http.ts"
import { TransfersHandlers } from "./modules/funding/http.ts"
import { GasHandlers } from "./modules/gas/http.ts"
import { IntentsHandlers } from "./modules/intents/http.ts"
import { MarketHandlers } from "./modules/market/http.ts"
import { NotificationsHandlers } from "./modules/notifications/http.ts"
import { PerformanceHandlers } from "./modules/performance/http.ts"
import { PlansHandlers } from "./modules/plans/http.ts"
import { PoliciesHandlers } from "./modules/policies/http.ts"
import { PortfolioHandlers } from "./modules/portfolio/http.ts"
import { PushHandlers } from "./modules/push/http.ts"
import { RecoveryApiHandlers } from "./modules/recovery/http.ts"
import { RpcBodyLimitLive, RpcHandlers } from "./modules/rpc/http.ts"
import { SystemHandlers } from "./modules/system/http.ts"
import { TradesHandlers } from "./modules/trading/http.ts"
import { ContractCheckLive, DefectReportingLive, MalformedIdsLive } from "./platform/http/Contract.ts"

/** Every group's handlers with the contract middleware; tests serve these in memory. */
export const ApiHandlers = Layer.mergeAll(
  SystemHandlers,
  EventsHandlers,
  AuthHandlers,
  AccountHandlers,
  RecoveryApiHandlers,
  MarketHandlers,
  PortfolioHandlers,
  PerformanceHandlers,
  TransfersHandlers,
  TradesHandlers,
  GasHandlers,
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

/** `/api/*`, the OpenAPI document at `/api/openapi.json` and its docs page at `/api/docs`. */
export const ApiRoutes = Layer.mergeAll(
  HttpApiBuilder.layer(BluechipApi, { openapiPath: "/api/openapi.json" }),
  HttpApiScalar.layer(BluechipApi, { path: "/api/docs" })
).pipe(Layer.provide(ApiHandlers))
