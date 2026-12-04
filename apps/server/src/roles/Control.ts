// The `control` role: the `singletons` shard group, one of each held by one runner and taken over by another when it
// stops. Alpaca's market data, and paper money's feeds where the deployment has paper money. The event log's months,
// the audit chains' daily check, and the event log's consumers that keep the activity projection and live fanout (any
// number of `control` copies share them). The chain watch (`ChainWatch`), one connection for every account. Every
// cron, and the watchers that sweep everyone's automations. Telegram's webhook registration.
import { ChainClient } from "@bluechip/chain/ChainClient"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ActivityProjection } from "../modules/activity/ActivityProjection.ts"
import { ExpireAgentsCron } from "../modules/agents/ExpireCron.ts"
import { ForeignSessionsCron } from "../modules/agents/ForeignSessionsCron.ts"
import { AuditVerifier } from "../modules/audit/AuditVerifier.ts"
import { ChallengesCron } from "../modules/auth/ChallengesCron.ts"
import { NewsWatcher } from "../modules/automations/watchers/NewsWatcher.ts"
import { PortfolioWatcher } from "../modules/automations/watchers/PortfolioWatcher.ts"
import { PriceWatcher } from "../modules/automations/watchers/PriceWatcher.ts"
import { ScheduleWatcher } from "../modules/automations/watchers/ScheduleWatcher.ts"
import { ChainWatchLive } from "../modules/chainwatch/ChainWatch.ts"
import { TelegramWebhookRegistration } from "../modules/channels/telegram/Telegram.ts"
import { LiveFanoutLive } from "../modules/events/LiveFanout.ts"
import { GasBillingCron } from "../modules/gas/BillingCron.ts"
import { HistoryCron } from "../modules/history/HistoryCron.ts"
import { ExpireIntentsCron } from "../modules/intents/ExpireCron.ts"
import { KnowledgeRefreshCron } from "../modules/knowledge/RefreshCron.ts"
import { Ledger } from "../modules/ledger/Ledger.ts"
import { LedgerCron } from "../modules/ledger/LedgerCron.ts"
import { ReconcileOnEvents } from "../modules/ledger/ReconcileOnEvents.ts"
import { ReconcileSweep } from "../modules/ledger/ReconcileSweep.ts"
import { MarketFeedLive } from "../modules/market/MarketFeed.ts"
import { MemoryDecayCron } from "../modules/memory/DecayCron.ts"
import { RecallEmbedCron } from "../modules/memory/EmbedCron.ts"
import { AgentNamesLive } from "../modules/names/AgentNamesConsumer.ts"
import { Erc8004ListingsLive } from "../modules/names/Erc8004ListingsConsumer.ts"
import { DigestCron } from "../modules/notifications/DigestCron.ts"
import { ReminderCron } from "../modules/notifications/ReminderCron.ts"
import { PaperFeeds } from "../modules/paper/PaperFeeds.ts"
import { DriftCron } from "../modules/performance/DriftCron.ts"
import { UsageCheck } from "../modules/plans/UsageCheck.ts"
import { PortfolioSnapshotCron } from "../modules/portfolio/SnapshotCron.ts"
import { TelemetryGauges } from "../modules/telemetry/TelemetryGauges.ts"
import { EventPartitions } from "../platform/eventlog/Partitions.ts"
import { whenScheduled } from "./Schedules.ts"

// What sweeps everyone's rows.
const Sweeps = whenScheduled(Layer.mergeAll(
  ExpireIntentsCron,
  ExpireAgentsCron,
  PortfolioSnapshotCron,
  LedgerCron,
  ReconcileSweep,
  ForeignSessionsCron,
  ReconcileOnEvents.live,
  UsageCheck,
  DriftCron,
  Ledger.repairOnStart,
  RecallEmbedCron,
  MemoryDecayCron,
  PriceWatcher.watch,
  ScheduleWatcher.watch,
  PortfolioWatcher.watch,
  NewsWatcher.watch,
  ReminderCron,
  DigestCron,
  TelemetryGauges.watch,
  HistoryCron,
  GasBillingCron,
  ChallengesCron,
  Layer.unwrap(Effect.gen(function*() {
    const chain = yield* ChainClient
    return chain.deployment.paper === null ? Layer.empty : PaperFeeds
  }))
))

/** The singletons, crons and the event log's shared consumers. */
export const ControlLive = Layer.mergeAll(
  MarketFeedLive,
  EventPartitions.cron,
  AuditVerifier.cron.pipe(Layer.provide(AuditVerifier.layer)),
  ActivityProjection.consume,
  AgentNamesLive,
  Erc8004ListingsLive,
  LiveFanoutLive,
  ChainWatchLive,
  KnowledgeRefreshCron,
  TelegramWebhookRegistration,
  Sweeps
)
