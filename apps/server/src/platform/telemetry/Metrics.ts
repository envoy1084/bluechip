import type { Executor, IntentSource } from "@bluechip/domain/intents/Intent"
import type { Venue } from "@bluechip/domain/policies/Venues"
import { venueOfRoute } from "@bluechip/domain/trading/Route"
import type { Route } from "@bluechip/domain/trading/Route"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Metric from "effect/Metric"

/**
 * One metric of the catalogue and the attribute names it is recorded with. Attributes are low cardinality: never an
 * id (those live on spans), so a dashboard reads a handful of series per metric.
 */
export interface Instrument<K extends string = string> {
  readonly name: string
  readonly kind: "counter" | "histogram" | "gauge"
  readonly unit: string
  readonly attributes: ReadonlyArray<K>
  readonly metric: Metric.Metric<number, unknown>
}

type Values<K extends string> = { readonly [Key in K]: string }

// OtlpMetrics reads a metric's unit from its `unit` attribute.
const counter = <const K extends string = never>(
  name: string,
  unit: string,
  description: string,
  attributes: ReadonlyArray<K> = []
): Instrument<K> => ({
  name,
  kind: "counter",
  unit,
  attributes,
  metric: Metric.counter(name, { description, attributes: { unit }, incremental: true })
})

const histogram = <const K extends string = never>(
  name: string,
  unit: string,
  description: string,
  boundaries: ReadonlyArray<number>,
  attributes: ReadonlyArray<K> = []
): Instrument<K> => ({
  name,
  kind: "histogram",
  unit,
  attributes,
  metric: Metric.histogram(name, { description, attributes: { unit }, boundaries })
})

const gauge = <const K extends string = never>(
  name: string,
  unit: string,
  description: string,
  attributes: ReadonlyArray<K> = []
): Instrument<K> => ({
  name,
  kind: "gauge",
  unit,
  attributes,
  metric: Metric.gauge(name, { description, attributes: { unit } })
})

/** Records `value` on `instrument` (adds to a counter, observes in a histogram, sets a gauge). */
export const record = <K extends string>(instrument: Instrument<K>, value: number, attributes: Values<K>) =>
  Metric.update(Metric.withAttributes(instrument.metric, attributes as Record<string, string>), value)

/** {@link record} outside an effect (the tracer), against the metric registry in `context`. */
export const recordUnsafe = <K extends string>(
  instrument: Instrument<K>,
  value: number,
  attributes: Values<K>,
  context: Context.Context<never>
) => Metric.withAttributes(instrument.metric, attributes as Record<string, string>).updateUnsafe(value, context)

/** Adds one to a counter. */
export const count = <K extends string>(instrument: Instrument<K>, attributes: Values<K>) =>
  record(instrument, 1, attributes)

/** Who asked, as the dashboards group it: you, an agent on its own, an automation, the assistant or Telegram. */
export const sourceOf = (source: IntentSource, executor: Executor): string => {
  switch (source) {
    case "owner":
      return executor === "agent" ? "agent" : "you"
    case "mcp":
      return "agent"
    case "channel":
      return "telegram"
    default:
      return source
  }
}

/** Where a route went, as the dashboards group it: its one venue (Aerodrome's pools as one), or `split` when it is
 * spread over two. */
export const venueOf = (route: Pick<Route, "legs">): Venue | "split" =>
  route.legs.length === 1 ? venueOfRoute(route.legs[0]!.venue) : "split"

/** Why a model call failed, as the models' error metric groups it, from the error's tag and message. */
export const modelErrorKind = (error: unknown): "overloaded" | "rate_limited" | "timeout" | "invalid" | "other" => {
  const text = `${(error as { _tag?: unknown })?._tag ?? ""} ${error instanceof Error ? error.message : String(error)}`
  if (/overloaded|\b529\b/i.test(text)) return "overloaded"
  if (/rate.?limit|\b429\b/i.test(text)) return "rate_limited"
  if (/timeout|timed out/i.test(text)) return "timeout"
  if (/invalid|\b400\b/i.test(text)) return "invalid"
  return "other"
}

/** USDC's base units (6 decimals) in dollars. */
export const usd = (usdc: bigint) => Number(usdc) / 1e6

/** How long since `start`, in seconds. */
export const secondsSince = (start: DateTime.DateTime) =>
  Effect.map(DateTime.now, (now) => (now.epochMilliseconds - start.epochMilliseconds) / 1000)

// Business

export const TradesFilled = counter("bluechip.trades.filled", "{trade}", "Trades filled", [
  "side",
  "source",
  "executor",
  "symbol",
  "venue"
])
export const TradesValue = counter("bluechip.trades.value", "USD", "Dollars traded", [
  "side",
  "source",
  "executor",
  "symbol"
])
export const TradesSize = histogram(
  "bluechip.trades.size",
  "USD",
  "Size of each filled trade",
  [5, 10, 25, 50, 100, 250, 500, 1_000, 5_000, 10_000],
  ["side", "source"]
)
export const TradesFees = counter(
  "bluechip.trades.fees",
  "USD",
  "What fills cost: the pool's fee, slippage and bluechip's fee",
  [
    "kind",
    "gas_paid_by"
  ]
)
export const TradesSlippage = histogram(
  "bluechip.trades.slippage",
  "{bp}",
  "A fill's price against its Chainlink reference",
  [1, 5, 10, 25, 50, 100, 200],
  ["side", "symbol"]
)
export const TradesFailed = counter("bluechip.trades.failed", "{trade}", "Trades sent that didn't fill", [
  "reason",
  "source"
])
export const IntentsCreated = counter("bluechip.intents.created", "{intent}", "Intents created", [
  "source",
  "executor",
  "batched"
])
export const IntentsEnded = counter("bluechip.intents.ended", "{intent}", "Intents ended, by how", [
  "outcome",
  "source",
  "executor"
])
export const IntentsDecided = counter(
  "bluechip.intents.decided",
  "{decision}",
  "What the pipeline decided, and why: the policy, wait or entitlement",
  ["decision", "reason", "source"]
)
export const IntentsDuration = histogram(
  "bluechip.intents.duration",
  "s",
  "From an intent's creation to its end",
  [1, 2, 5, 10, 30, 60, 300, 3_600, 86_400],
  ["outcome", "source", "executor"]
)
export const IntentsOpen = gauge("bluechip.intents.open", "{intent}", "Intents not ended, by status", ["status"])
export const ApprovalsRequested = counter("bluechip.approvals.requested", "{approval}", "Trades waiting for you", [
  "reason"
])
export const ApprovalsResolved = counter("bluechip.approvals.resolved", "{approval}", "Approvals that ended", [
  "outcome",
  "surface"
])
export const ApprovalsTimeToResolve = histogram(
  "bluechip.approvals.time_to_resolve",
  "s",
  "From asking you to your answer (or its expiry)",
  [10, 30, 60, 300, 900, 3_600, 21_600, 86_400],
  ["outcome"]
)
export const BatchesCreated = counter("bluechip.batches.created", "{batch}", "Plans of several trades", [
  "legs",
  "waves"
])
export const BatchesWavesSent = counter("bluechip.batches.waves_sent", "{wave}", "Waves of a plan sent or split", [
  "outcome"
])
export const RoutesPlanned = counter("bluechip.routes.planned", "{plan}", "Routes chosen, by why and where", [
  "choice",
  "venue"
])
export const RoutesCandidates = counter(
  "bluechip.routes.candidates",
  "{candidate}",
  "Candidates compared, quoted or rejected and why",
  ["venue", "outcome"]
)
export const RoutesEdge = histogram(
  "bluechip.routes.edge",
  "{bp}",
  "What the chosen route brings after gas over the exchange's single pool",
  [0, 1, 5, 10, 25, 50, 100, 250],
  ["venue"]
)
export const GasDecided = counter("bluechip.gas.decided", "{operation}", "Who pays an operation's gas, or wait", [
  "kind",
  "payer"
])
export const GasPaid = counter("bluechip.gas.paid", "USD", "Gas operations cost, by who paid", ["kind", "payer"])
export const GasBilled = counter("bluechip.gas.billed", "USD", "Gas Alchemy billed for bluechip's sponsored operations")
export const GasBillingDrift = counter(
  "bluechip.gas.billing_drift",
  "{operation}",
  "Sponsored operations Alchemy billed more than a tenth apart from what bluechip worked out"
)
export const GasHeld = gauge("bluechip.gas.held", "USD", "Gas held for operations in flight", ["payer"])
export const GasSponsoredDayLeft = gauge(
  "bluechip.gas.sponsored_day_left",
  "USD",
  "Sponsored gas left under everyone's daily cap"
)
export const LimitsReached = counter("bluechip.limits.reached", "{refusal}", "Refusals at a plan's limit", [
  "entitlement"
])
export const SwitchesOff = gauge("bluechip.switches.off", "{switch}", "1 while a switch is off", ["switch"])
export const ExportsCreated = counter("bluechip.exports.created", "{export}", "Exports built", [
  "kind",
  "format",
  "outcome"
])
export const FeedbackGiven = counter("bluechip.feedback", "{report}", "Feedback received, by who told it", [
  "source",
  "kind"
])
export const Deposits = counter("bluechip.deposits", "{deposit}", "USDC deposits seen", ["network"])
export const DepositsValue = counter("bluechip.deposits.value", "USD", "Dollars deposited", ["network"])
export const Withdrawals = counter("bluechip.withdrawals", "{withdrawal}", "Withdrawals", ["outcome"])
export const PaymentsMetric = counter("bluechip.billing.payments", "{payment}", "Plan payments, paid or failed", [
  "plan",
  "outcome"
])
export const WithdrawalsValue = counter("bluechip.withdrawals.value", "USD", "Dollars withdrawn", ["outcome"])
export const FaucetMints = counter("bluechip.faucet.mints", "{mint}", "Paper money faucet requests", ["outcome"])
export const FaucetValue = counter("bluechip.faucet.value", "USD", "Paper dollars minted")
export const ChainWatchFacts = counter("bluechip.chainwatch.facts", "{fact}", "Chain facts recorded", ["kind"])
export const ChainWatchReconnects = counter(
  "bluechip.chainwatch.reconnects",
  "{reconnect}",
  "Times the chain watch's connection dropped"
)
export const ChainWatchReverted = counter(
  "bluechip.chainwatch.reverted",
  "{fact}",
  "Chain facts undone by a reorganisation",
  ["kind"]
)
export const ChainWatchLag = gauge(
  "bluechip.chainwatch.lag_blocks",
  "{block}",
  "Blocks between the chain's head and what the watch has seen"
)
export const ReconcileAccounts = counter(
  "bluechip.reconcile.accounts",
  "{account}",
  "Accounts reconciled, or left for the next round",
  ["outcome"]
)
export const ReconcileUnexplained = counter(
  "bluechip.reconcile.unexplained",
  "{adjustment}",
  "Balance changes the ledger can't explain",
  ["asset"]
)
export const ReconcileGasInUsdc = counter(
  "bluechip.reconcile.gas_in_usdc",
  "{account}",
  "Accounts reconciled with the USDC Circle's paymaster took for their gas taken off their expected cash"
)
export const UsersSignedUp = counter("bluechip.users.signed_up", "{user}", "Sign-ups")
export const UsersSignedIn = counter("bluechip.users.signed_in", "{sign_in}", "Sign-ins", ["method", "outcome"])
export const UsersEligibility = counter("bluechip.users.eligibility", "{answer}", "Eligibility answers", ["answer"])
export const UsersActive = gauge("bluechip.users.active", "{user}", "People with a session or an intent", ["window"])
export const AgentsCreated = counter("bluechip.agents.created", "{agent}", "Agents drafted", ["template"])
export const AgentsLocked = counter("bluechip.agents.locked", "{agent}", "Agents locked onchain", [
  "template",
  "outcome"
])
export const AgentsLifecycle = counter("bluechip.agents.lifecycle", "{change}", "Agents paused, resumed, removed…", [
  "change"
])
export const AgentsMoved = counter("bluechip.agents.moved", "{agent}", "Agents moved to newer contracts", ["to"])
export const AgentsActive = gauge("bluechip.agents.active", "{agent}", "Agents by state", ["state"])
export const PlansActive = gauge("bluechip.plans.active", "{user}", "Users by the plan in force", ["plan"])
export const AgentsSessionsExpiring = gauge(
  "bluechip.agents.sessions_expiring",
  "{session}",
  "Agent sessions ending soon",
  ["within"]
)
export const AutomationsCreated = counter("bluechip.automations.created", "{automation}", "Automations created", [
  "trigger",
  "action",
  "created_by"
])
export const AutomationsRuns = counter("bluechip.automations.runs", "{run}", "Automation runs", [
  "trigger",
  "action",
  "outcome"
])
export const AutomationsSkipped = counter("bluechip.automations.skipped", "{run}", "Runs skipped, by why", [
  "reason"
])
export const AutomationsDeferred = counter(
  "bluechip.automations.deferred",
  "{fire}",
  "Fires seen outside the regular session, left for the open",
  ["trigger"]
)
export const AutomationsScheduleLag = histogram(
  "bluechip.automations.schedule_lag",
  "s",
  "From a schedule's time to its claim",
  [1, 5, 15, 30, 60, 300]
)
export const AutomationsJudgments = counter("bluechip.automations.judgments", "{judgment}", "Model judgments", [
  "preset",
  "verdict"
])
export const AutomationsActive = gauge("bluechip.automations.active", "{automation}", "Active automations", [
  "trigger"
])
export const AssistantTurns = counter("bluechip.assistant.turns", "{turn}", "Assistant turns", ["surface", "outcome"])
export const AssistantToolCalls = counter("bluechip.assistant.tool_calls", "{call}", "Assistant tool calls", [
  "tool",
  "risk",
  "outcome"
])
export const AssistantCards = counter("bluechip.assistant.cards", "{card}", "Cards shown and answered", [
  "kind",
  "outcome"
])
export const AssistantTradesHeld = counter(
  "bluechip.assistant.trades_held",
  "{plan}",
  "Agents' trades the assistant proposed after reading text from outside bluechip, held for approval",
  ["source"]
)
export const LlmTokens = counter("bluechip.llm.tokens", "{token}", "Model tokens", ["model", "feature", "kind"])
export const LlmCost = counter("bluechip.llm.cost", "USD", "Model cost", ["model", "feature"])
export const LlmDuration = histogram(
  "bluechip.llm.duration",
  "ms",
  "Model call latency",
  [250, 500, 1_000, 2_000, 5_000, 10_000, 20_000, 60_000],
  ["model", "feature", "outcome"]
)
export const LlmErrors = counter("bluechip.llm.errors", "{error}", "Model calls that failed", [
  "model",
  "feature",
  "kind"
])
export const LlmBudgetExhausted = counter(
  "bluechip.llm.budget_exhausted",
  "{user_day}",
  "People whose daily assistant budget ran out"
)
export const EmbeddingsCalls = counter("bluechip.embeddings.calls", "{call}", "Embedding calls", ["model", "outcome"])
export const EmbeddingsBacklog = gauge("bluechip.embeddings.backlog", "{row}", "Recall rows not embedded yet")
export const TelegramMessages = counter("bluechip.telegram.messages", "{message}", "Telegram messages", [
  "direction",
  "kind"
])
export const ChannelsLinks = counter("bluechip.channels.links", "{link}", "Chat accounts linked and unlinked", [
  "platform",
  "change"
])
export const NotificationsCreated = counter(
  "bluechip.notifications.created",
  "{notification}",
  "Notifications created",
  ["kind", "severity"]
)
export const NotificationsDelivered = counter(
  "bluechip.notifications.delivered",
  "{delivery}",
  "Notification deliveries",
  ["channel", "kind", "outcome"]
)
export const NotificationsDelay = histogram(
  "bluechip.notifications.delay",
  "s",
  "From a notification to its delivery",
  [1, 5, 30, 60, 300, 3_600],
  ["channel"]
)
export const NotificationsRestarted = counter(
  "bluechip.notifications.restarted",
  "{delivery}",
  "Pending deliveries started again when their notification was added again",
  ["channel"]
)
export const PushSubscriptions = counter("bluechip.push.subscriptions", "{subscription}", "Push subscriptions", [
  "change"
])
export const Recovery = counter("bluechip.recovery", "{request}", "Recovery keys and requests", ["change"])
export const Passkeys = counter("bluechip.passkeys", "{passkey}", "Passkeys added and removed", ["change"])
export const DevicesSignedOut = counter("bluechip.devices.signed_out", "{device}", "Devices signed out", ["scope"])

// Operational

export const HttpServerDuration = histogram(
  "http.server.request.duration",
  "ms",
  "HTTP request duration",
  [5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000],
  ["http.route", "http.request.method", "http.response.status_class", "error.type"]
)
export const HttpActiveStreams = gauge("http.server.active_streams", "{stream}", "Open live event streams", [
  "http.route"
])
export const HttpRefused = counter("bluechip.http.refused", "{request}", "Requests refused before a route ran", [
  "reason"
])
export const StartupRefused = counter("bluechip.startup.refused", "{start}", "Starts refused by a startup check", [
  "check"
])
export const RpcProxyCalls = counter("bluechip.rpc_proxy.calls", "{call}", "The web app's chain reads", [
  "rpc.method",
  "outcome"
])
export const DbOperationDuration = histogram(
  "db.client.operation.duration",
  "ms",
  "SQL statement duration",
  [1, 2, 5, 10, 25, 50, 100, 250, 1_000],
  ["db.operation", "db.table"]
)
export const DbTransactionDuration = histogram(
  "db.client.transaction.duration",
  "ms",
  "SQL transaction duration",
  [1, 2, 5, 10, 25, 50, 100, 250, 1_000],
  ["outcome"]
)
export const DbConnections = gauge("db.client.connections", "{connection}", "Database connections", ["state"])
export const AggregatorsDuration = histogram(
  "bluechip.aggregators.duration",
  "ms",
  "How long an aggregator took to quote",
  [50, 100, 200, 400, 600, 800, 1_000],
  ["aggregator", "outcome"]
)
export const BundlerHealthy = gauge("bluechip.bundler.healthy", "1", "1 while the bundler answers")
export const SenderSubmitted = counter("bluechip.sender.submitted", "{op}", "Operations handed to the sender", [
  "kind",
  "priority",
  "outcome"
])
export const SenderSlotWait = histogram(
  "bluechip.sender.slot_wait",
  "s",
  "How long an operation waited for one of its account's slots",
  [0.1, 1, 5, 15, 60, 300, 600],
  ["priority"]
)
export const UserOpsInFlight = gauge("bluechip.user_ops.in_flight", "{op}", "Operations queued or with the bundler", [
  "status"
])
export const UserOpsLatency = histogram(
  "bluechip.user_ops.latency",
  "s",
  "From sending a user operation to its receipt",
  [1, 2, 4, 8, 15, 30, 60, 120],
  ["kind", "executor"]
)
export const UserOpsOutcome = counter("bluechip.user_ops.outcome", "{op}", "How user operations ended", [
  "kind",
  "executor",
  "outcome"
])
export const UserOpsResent = counter("bluechip.user_ops.resent", "{op}", "Agents' operations sent again after a drop")
export const UserOpsUnresolved = counter(
  "bluechip.user_ops.unresolved",
  "{check}",
  "Looks at an operation that found it neither included nor gone, so it was kept pending",
  ["kind", "executor"]
)
export const ReservationsHeld = counter(
  "bluechip.reservations.held",
  "{hold}",
  "Cash and shares asked to be held for an operation (an agent's, or one you signed), and whether they were there",
  ["holder", "outcome"]
)
export const GasPrice = gauge("bluechip.gas.price", "gwei", "Base's gas price")
export const WorkflowDuration = histogram(
  "bluechip.engine.workflow.duration",
  "s",
  "Workflow run duration",
  [0.1, 0.5, 1, 2, 5, 10, 30, 60, 300],
  ["workflow", "outcome"]
)
export const WorkflowRetries = counter("bluechip.engine.workflow.retries", "{retry}", "Activities tried again", [
  "workflow",
  "activity"
])
export const EngineBacklog = gauge("bluechip.engine.backlog", "{message}", "Engine messages not processed", ["entity"])
export const DeskQueue = gauge("bluechip.desk.queue", "{step}", "Desk steps waiting across accounts")
export const CronRuns = counter("bluechip.cron.runs", "{run}", "Cron runs", ["cron", "outcome"])
export const CronLag = histogram("bluechip.cron.lag", "s", "From a cron's time to its start", [1, 5, 30, 60, 300], [
  "cron"
])
export const EventsConsumed = counter("bluechip.events.consumed", "{event}", "Events consumers handled", [
  "group",
  "outcome"
])
export const EventsSetAside = counter(
  "bluechip.events.set_aside",
  "{event}",
  "Events a consumer logged and passed by, so the events behind them went on",
  ["group"]
)
export const ConsumerLag = gauge(
  "bluechip.events.consumer_lag",
  "s",
  "Age of the oldest event a consumer group hasn't handled",
  ["group"]
)
export const HistoryArchived = counter("bluechip.history.archived", "{row}", "Log rows archived and dropped", [
  "log"
])
export const MarketPriceAge = gauge("bluechip.market.price_age", "s", "Seconds since the newest price", [
  "source",
  "symbol"
])
export const MarketFeedGap = gauge("bluechip.market.feed_gap", "{bp}", "Alpaca and Chainlink apart", ["symbol"])
export const MarketStreamReconnects = counter(
  "bluechip.market.stream_reconnects",
  "{reconnect}",
  "Alpaca stream reconnects",
  ["stream"]
)
export const NewsItems = counter("bluechip.news.items", "{item}", "News items read")
export const PaperOperatorBalance = gauge("bluechip.paper.operator_balance", "ETH", "Paper operator's ETH")
export const PaperFeedPushes = counter("bluechip.paper.feed_pushes", "{push}", "Paper price feed pushes", [
  "outcome",
  "feeds"
])
export const PaperFeedAge = gauge("bluechip.paper.feed_age", "s", "Age of a paper feed's round", ["symbol"])
export const NotifierErrors = counter("bluechip.notifier.errors", "{error}", "Notifier failures", [
  "channel",
  "retryable"
])
