// The features' services, for every role.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { DevChain } from "@bluechip/chain/DevChain"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Accounts } from "../modules/accounts/Accounts.ts"
import { Passkeys } from "../modules/accounts/Passkeys.ts"
import { Activity } from "../modules/activity/Activity.ts"
import { AdminActions } from "../modules/admin/AdminActions.ts"
import { AdminAuth } from "../modules/admin/AdminAuth.ts"
import { AdminPasskeys } from "../modules/admin/AdminPasskeys.ts"
import { AdminUsers } from "../modules/admin/AdminUsers.ts"
import { AgentRequests } from "../modules/agents/AgentRequests.ts"
import { Agents } from "../modules/agents/Agents.ts"
import { AgentSessions } from "../modules/agents/AgentSessions.ts"
import { AgentStore } from "../modules/agents/AgentStore.ts"
import { AgentUpgrades } from "../modules/agents/AgentUpgrades.ts"
import { ForeignSessions } from "../modules/agents/ForeignSessions.ts"
import { Assistant } from "../modules/assistant/Assistant.ts"
import { AssistantToolsLive } from "../modules/assistant/AssistantTools.ts"
import { Budgets } from "../modules/assistant/Budgets.ts"
import { Cards } from "../modules/assistant/Cards.ts"
import { Conversations } from "../modules/assistant/Conversations.ts"
import { Titles } from "../modules/assistant/Titles.ts"
import { AuditLog } from "../modules/audit/AuditLog.ts"
import { SupportAccess } from "../modules/audit/SupportAccess.ts"
import { LiveSessionsLive } from "../modules/auth/Authentication.ts"
import { Challenges } from "../modules/auth/Challenges.ts"
import { Sessions } from "../modules/auth/Sessions.ts"
import { WebAuthn } from "../modules/auth/WebAuthn.ts"
import { AutomationRunner } from "../modules/automations/AutomationRunner.ts"
import { AutomationRuns } from "../modules/automations/AutomationRuns.ts"
import { Automations } from "../modules/automations/Automations.ts"
import { Judgments } from "../modules/automations/Judgments.ts"
import { NewsItems } from "../modules/automations/NewsItems.ts"
import { NewsWatcher } from "../modules/automations/watchers/NewsWatcher.ts"
import { PortfolioTriggers } from "../modules/automations/watchers/PortfolioTriggers.ts"
import { PortfolioWatcher } from "../modules/automations/watchers/PortfolioWatcher.ts"
import { PriceWatcher } from "../modules/automations/watchers/PriceWatcher.ts"
import { ScheduleWatcher } from "../modules/automations/watchers/ScheduleWatcher.ts"
import { Payments } from "../modules/billing/Payments.ts"
import { ChainFacts } from "../modules/chainwatch/ChainFacts.ts"
import { Receipts } from "../modules/chainwatch/Receipts.ts"
import { ChannelLinks } from "../modules/channels/ChannelLinks.ts"
import { ChatBot } from "../modules/channels/ChatBot.ts"
import { ChatNotifier } from "../modules/channels/ChatNotifier.ts"
import { TelegramConfig } from "../modules/channels/telegram/TelegramConfig.ts"
import { Exports } from "../modules/exports/Exports.ts"
import { Faucet } from "../modules/faucet/Faucet.ts"
import { FeedbackInbox } from "../modules/feedback/FeedbackInbox.ts"
import { Transfers } from "../modules/funding/Transfers.ts"
import { Withdrawals } from "../modules/funding/Withdrawals.ts"
import { GasBilling } from "../modules/gas/GasBilling.ts"
import { GasPolicy } from "../modules/gas/GasPolicy.ts"
import { History } from "../modules/history/History.ts"
import { AgentExecutor } from "../modules/intents/AgentExecutor.ts"
import { Intents } from "../modules/intents/Intents.ts"
import { IntentStore } from "../modules/intents/IntentStore.ts"
import { Reservations } from "../modules/intents/Reservations.ts"
import { AgentJournal } from "../modules/journal/AgentJournal.ts"
import { Knowledge } from "../modules/knowledge/Knowledge.ts"
import { Ledger } from "../modules/ledger/Ledger.ts"
import { ReconcileOnEvents } from "../modules/ledger/ReconcileOnEvents.ts"
import { Reconciliation } from "../modules/ledger/Reconciliation.ts"
import { Charts } from "../modules/market/Charts.ts"
import { MarketPrices } from "../modules/market/MarketPrices.ts"
import { Quoter } from "../modules/market/Quoter.ts"
import { Stocks } from "../modules/market/Stocks.ts"
import { ConversationMemory } from "../modules/memory/ConversationMemory.ts"
import { Memories } from "../modules/memory/Memories.ts"
import { MemoryExtractor } from "../modules/memory/MemoryExtractor.ts"
import { Recall } from "../modules/memory/Recall.ts"
import { RecallIndex } from "../modules/memory/RecallIndex.ts"
import { AccountProfiles } from "../modules/names/AccountProfiles.ts"
import { AgentNames } from "../modules/names/AgentNames.ts"
import { EnsLookup } from "../modules/names/EnsLookup.ts"
import { EnsNames } from "../modules/names/EnsNames.ts"
import { Erc8004Listings } from "../modules/names/Erc8004Listings.ts"
import { NameRegistry } from "../modules/names/NameRegistry.ts"
import { Names } from "../modules/names/Names.ts"
import { PrimaryNames } from "../modules/names/PrimaryNames.ts"
import { Deliveries } from "../modules/notifications/Deliveries.ts"
import { Notifications } from "../modules/notifications/Notifications.ts"
import { Notifiers } from "../modules/notifications/Notifiers.ts"
import { Reminders } from "../modules/notifications/Reminders.ts"
import { Operator } from "../modules/paper/Operator.ts"
import { Drift } from "../modules/performance/Drift.ts"
import { Performance } from "../modules/performance/Performance.ts"
import { Entitlements } from "../modules/plans/Entitlements.ts"
import { SavedTemplates } from "../modules/policies/SavedTemplates.ts"
import { AccountBalances } from "../modules/portfolio/AccountBalances.ts"
import { Portfolios } from "../modules/portfolio/Portfolios.ts"
import { PortfolioSnapshots } from "../modules/portfolio/PortfolioSnapshots.ts"
import { PushConfig } from "../modules/push/PushConfig.ts"
import { PushNotifier } from "../modules/push/PushNotifier.ts"
import { PushSubscriptions } from "../modules/push/PushSubscriptions.ts"
import { Recoveries } from "../modules/recovery/Recoveries.ts"
import { RecoveryKeys } from "../modules/recovery/RecoveryKeys.ts"
import { RecoveryOperations } from "../modules/recovery/RecoveryOperations.ts"
import { RecoveryStore } from "../modules/recovery/RecoveryStore.ts"
import { AggregatorQuotes } from "../modules/routing/AggregatorQuotes.ts"
import { PoolQuotes } from "../modules/routing/PoolQuotes.ts"
import { RoutePlanner } from "../modules/routing/RoutePlanner.ts"
import { RpcProxy } from "../modules/rpc/RpcProxy.ts"
import { Bundlers } from "../modules/sending/Bundlers.ts"
import { Sender } from "../modules/sending/Sender.ts"
import { OwnerOperations } from "../modules/signing/OwnerOperations.ts"
import { SigningRequests } from "../modules/signing/SigningRequests.ts"
import { TelemetryGauges } from "../modules/telemetry/TelemetryGauges.ts"
import { TradeLedger } from "../modules/trading/TradeLedger.ts"
import { Trades } from "../modules/trading/Trades.ts"
import { Callers } from "../platform/http/Caller.ts"
import { LiveEvents } from "../platform/live/LiveEvents.ts"
import { Namera } from "../platform/namera/Namera.ts"
import type { Slots } from "../platform/slots/Slots.ts"

/**
 * What only some networks have, read with `Effect.serviceOption`: the local chain's controls (`DevChain`, on `local`)
 * and paper money's operator (`Operator`, where the deployment has paper money). The dev endpoints and the faucet
 * answer from whichever is there, or refuse.
 */
const NetworkLive: Layer.Layer<never, Config.ConfigError, ChainClient | Slots> = Layer.unwrap(Effect.gen(function*() {
  const chain = yield* ChainClient
  if (chain.network === "local") return DevChain.layer
  return chain.deployment.paper === null ? Layer.empty : Operator.layer
}))

/**
 * Every feature's services, wired to each other: what the HTTP handlers, the workers' entities and workflows and the
 * control role's singletons run on. Each line provides the ones below it. The role's process provides the rest: the
 * platform (`PlatformLive`), the adapters (market data, the assistant's models, the embedder), product analytics, the
 * chat router, keys and object storage.
 */
export const FeaturesLive = Layer.mergeAll(ChatBot.layer, Deliveries.layer, Reminders.layer).pipe(
  Layer.provideMerge(Layer.mergeAll(Assistant.layer, Notifiers.layer)),
  Layer.provideMerge(Layer.mergeAll(PushNotifier.layer, ChatNotifier.layer)),
  Layer.provideMerge(
    Layer.mergeAll(PriceWatcher.layer, ScheduleWatcher.layer, PortfolioTriggers.layer, NewsWatcher.layer)
  ),
  Layer.provideMerge(Layer.mergeAll(AutomationRunner.layer, TelemetryGauges.layer, PortfolioWatcher.layer)),
  Layer.provideMerge(
    Layer.mergeAll(
      AssistantToolsLive,
      MemoryExtractor.layer,
      Titles.layer,
      ConversationMemory.layer,
      Judgments.layer,
      NewsItems.layer
    )
  ),
  Layer.provideMerge(Conversations.layer),
  Layer.provideMerge(Layer.mergeAll(Cards.layer, Budgets.layer)),
  Layer.provideMerge(Layer.mergeAll(Intents.layer, Memories.layer, Automations.layer, RecoveryKeys.layer, Drift.layer)),
  Layer.provideMerge(Layer.mergeAll(Recoveries.layer, AgentUpgrades.layer, PrimaryNames.layer, Erc8004Listings.layer)),
  Layer.provideMerge(AccountProfiles.layer),
  Layer.provideMerge(
    Layer.mergeAll(
      Trades.layer,
      Portfolios.layer,
      Withdrawals.layer,
      Payments.layer,
      Names.layer,
      AgentNames.layer,
      Agents.layer,
      AgentRequests.layer,
      Passkeys.layer,
      ReconcileOnEvents.layer,
      Callers.layer.pipe(Layer.provide(LiveSessionsLive))
    )
  ),
  Layer.provideMerge(ForeignSessions.layer),
  Layer.provideMerge(Layer.mergeAll(
    SigningRequests.layer,
    AgentStore.layer,
    AgentExecutor.layer,
    TradeLedger.layer,
    RecoveryOperations.layer,
    Reconciliation.layer,
    Performance.layer
  )),
  Layer.provideMerge(
    Layer.mergeAll(
      Accounts.layer,
      Sessions.layer,
      AdminPasskeys.layer,
      OwnerOperations.layer,
      RecoveryStore.layer,
      AgentSessions.layer,
      IntentStore.layer,
      Quoter.layer,
      RoutePlanner.layer,
      Reservations.layer,
      Charts.layer,
      Stocks.layer,
      PortfolioSnapshots.layer,
      ChannelLinks.layer,
      Ledger.layer,
      EnsNames.layer
    )
  ),
  Layer.provideMerge(
    Layer.mergeAll(
      MarketPrices.layer,
      Sender.layer,
      PoolQuotes.layer,
      AggregatorQuotes.layer,
      AuditLog.layer,
      WebAuthn.layer,
      Challenges.layer,
      SavedTemplates.layer,
      Transfers.layer,
      Activity.layer,
      AutomationRuns.layer,
      Recall.layer,
      Knowledge.layer,
      Faucet.layer,
      GasBilling.layer,
      EnsLookup.layer
    )
  ),
  Layer.provideMerge(
    Layer.mergeAll(
      AgentJournal.layer,
      Notifications.layer,
      Receipts.layer,
      Bundlers.layer,
      GasPolicy.layer,
      AdminActions.layer,
      AdminUsers.layer,
      Exports.layer,
      FeedbackInbox.layer,
      History.layer,
      SupportAccess.layer
    )
  ),
  // Above the balances, so the chain's facts clear the same cache the pages read.
  Layer.provideMerge(ChainFacts.layer),
  Layer.provideMerge(
    Layer.mergeAll(
      LiveEvents.layer,
      Namera.layer,
      AccountBalances.layer,
      RecallIndex.layer,
      PushSubscriptions.layer,
      PushConfig.layer,
      TelegramConfig.layer,
      RpcProxy.layer,
      Entitlements.layer,
      AdminAuth.layer,
      NameRegistry.layer,
      NetworkLive
    )
  )
)
