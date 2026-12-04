/**
 * bluechip's HTTP API: every group, served under `/api`.
 *
 * @since 0.0.0
 */
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"
import { AccountApi } from "./api/AccountApi.ts"
import { ActivityApi } from "./api/ActivityApi.ts"
import { AdminApi } from "./api/AdminApi.ts"
import { AdminAuthApi } from "./api/AdminAuthApi.ts"
import { AgentsApi } from "./api/AgentsApi.ts"
import { AssistantApi } from "./api/AssistantApi.ts"
import { AuditApi } from "./api/AuditApi.ts"
import { AuthApi } from "./api/AuthApi.ts"
import { AutomationsApi } from "./api/AutomationsApi.ts"
import { BillingApi } from "./api/BillingApi.ts"
import { ChannelsApi } from "./api/ChannelsApi.ts"
import { DevApi } from "./api/DevApi.ts"
import { EventsApi } from "./api/EventsApi.ts"
import { ExportsApi } from "./api/ExportsApi.ts"
import { FaucetApi } from "./api/FaucetApi.ts"
import { FeedbackApi } from "./api/FeedbackApi.ts"
import { GasApi } from "./api/GasApi.ts"
import { IntentsApi } from "./api/IntentsApi.ts"
import { MarketApi } from "./api/MarketApi.ts"
import { NamesApi } from "./api/NamesApi.ts"
import { NotificationsApi } from "./api/NotificationsApi.ts"
import { PerformanceApi } from "./api/PerformanceApi.ts"
import { PlansApi } from "./api/PlansApi.ts"
import { PoliciesApi } from "./api/PoliciesApi.ts"
import { PortfolioApi } from "./api/PortfolioApi.ts"
import { PublicApi } from "./api/PublicApi.ts"
import { PushApi } from "./api/PushApi.ts"
import { AccountRecoveryApi, RecoveringApi, RecoveryApi } from "./api/RecoveryApi.ts"
import { RpcApi } from "./api/RpcApi.ts"
import { SystemApi } from "./api/SystemApi.ts"
import { TradesApi } from "./api/TradesApi.ts"
import { TransfersApi } from "./api/TransfersApi.ts"
import { ContractCheck, DefectReporting, MalformedIds } from "./Contract.ts"

/**
 * The contract shared by the server (handlers) and the web app (typed client). Groups are added by the feature that
 * needs them; the middleware applies to every group added before it.
 *
 * @stability unstable
 * @category api
 * @since 0.0.0
 */
export class BluechipApi extends HttpApi.make("bluechip")
  .add(SystemApi)
  .add(EventsApi)
  .add(AuthApi)
  .add(AccountApi)
  .add(AccountRecoveryApi)
  .add(RecoveryApi)
  .add(RecoveringApi)
  .add(MarketApi)
  .add(PortfolioApi)
  .add(PerformanceApi)
  .add(TransfersApi)
  .add(TradesApi)
  .add(PoliciesApi)
  .add(AgentsApi)
  .add(IntentsApi)
  .add(AutomationsApi)
  .add(ActivityApi)
  .add(AuditApi)
  .add(PlansApi)
  .add(BillingApi)
  .add(GasApi)
  .add(NamesApi)
  .add(PublicApi)
  .add(ExportsApi)
  .add(FeedbackApi)
  .add(AssistantApi)
  .add(NotificationsApi)
  .add(PushApi)
  .add(ChannelsApi)
  .add(FaucetApi)
  .add(DevApi)
  .add(RpcApi)
  .add(AdminAuthApi)
  .add(AdminApi)
  .middleware(DefectReporting)
  .middleware(MalformedIds)
  .middleware(ContractCheck)
  .prefix("/api")
  .annotateMerge(OpenApi.annotations({ title: "bluechip API", version: "0.0.0" }))
{}
