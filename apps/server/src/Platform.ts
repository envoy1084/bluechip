// What every role runs on: config, logging and telemetry; the chain; the app's database (through PgBouncer), Valkey
// and the engine (on its own database); live events, switches, the shared rate limiter and market prices, all over
// Valkey, so one `ROLE=all` process goes through the code paths a hundred will; the event log, its consumers, and the
// audit log; and the startup checks (`StartupChecks`), which stop a process whose settings contradict themselves.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import { AppConfig } from "./config/AppConfig.ts"
import { LoggingLive } from "./config/Logging.ts"
import { StartupChecksLive } from "./config/StartupChecks.ts"
import { AuditLog } from "./modules/audit/AuditLog.ts"
import { Alpaca } from "./modules/market/alpaca/Alpaca.ts"
import { MarketPrices } from "./modules/market/MarketPrices.ts"
import { Database } from "./platform/db/Database.ts"
import { EngineLive } from "./platform/engine/Engine.ts"
import { EventConsumers } from "./platform/eventlog/EventConsumers.ts"
import { EventLog } from "./platform/eventlog/EventLog.ts"
import { EventPartitions } from "./platform/eventlog/Partitions.ts"
import { LiveEvents } from "./platform/live/LiveEvents.ts"
import { RateLimiterLive } from "./platform/ratelimit/RateLimits.ts"
import { Slots } from "./platform/slots/Slots.ts"
import { Switches } from "./platform/switches/Switches.ts"
import { TelemetryLive } from "./platform/telemetry/Telemetry.ts"
import { TelemetryConfig } from "./platform/telemetry/TelemetryConfig.ts"
import { ValkeyLive } from "./platform/valkey/Valkey.ts"

/** The platform, for any role. */
export const PlatformLive = Layer.mergeAll(AuditLog.layer, EventPartitions.layer, StartupChecksLive).pipe(
  Layer.provideMerge(Layer.mergeAll(
    LiveEvents.layer,
    Switches.layer,
    RateLimiterLive,
    Slots.layer,
    MarketPrices.layer,
    EventLog.layer,
    EventConsumers.layer
  )),
  Layer.provideMerge(Layer.mergeAll(Database.layer, ValkeyLive, EngineLive, Alpaca.layer, FetchHttpClient.layer)),
  Layer.provideMerge(Layer.mergeAll(ChainClient.layer, ChainDeployment.layer, AppConfig.layer, TelemetryConfig.layer)),
  Layer.provide(TelemetryLive),
  Layer.provide(LoggingLive)
)
