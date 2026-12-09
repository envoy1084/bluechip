/**
 * The events the server sends to analytics, one per fact it is the source of truth for: sign-ups, money, trades,
 * agents, intents, automations, gas, plans and limits, exports, the assistant, notifications and the account's safety. Exact dollars appear only
 * here, on money events (`usd`); every other amount is a {@link UsdBucket}.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { ExportFormat, ExportKind } from "../exports/Export.ts"
import { FeedbackKind, FeedbackSource } from "../feedback/Feedback.ts"
import { GasMode } from "../gas/Gas.ts"
import { RefusalKind } from "../intents/RefusalKind.ts"
import { Direction } from "../policies/Trade.ts"
import { Venue } from "../policies/Venues.ts"
import { Choice } from "../trading/Route.ts"
import { UsdBucket } from "./Buckets.ts"
import { Executor, Side, Surface, TradeSource } from "./Properties.ts"

const Seconds = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
const Usd = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
// How an agent trades, as people set it: which way, where (the best price, or Aerodrome only) and on closed markets.
const AgentShape = {
  direction: Direction,
  where: Schema.Literals(["best_price", "aerodrome"]),
  trades_while_closed: Schema.Boolean
}

const AgentBy = Schema.Literals(["you", "pause_all", "telegram", "expiry"])

const agentLifecycle = <const Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, {
    template: Schema.String,
    by: AgentBy,
    changed_policies: Schema.Array(Schema.String)
  })

/**
 * Every server event, by name (`_tag`).
 *
 * @stability unstable
 * @category catalog
 * @since 0.0.0
 */
export const SERVER_EVENTS = [
  // Auth and onboarding
  Schema.TaggedStruct("signed_up", {
    method: Schema.Literals(["passkey", "soft_passkey"]),
    authenticator: Schema.Literals(["platform", "cross_platform"]),
    device_class: Schema.Literals(["mobile", "desktop", "tablet", "unknown"])
  }),
  Schema.TaggedStruct("signed_in", {
    method: Schema.Literals(["passkey", "discoverable"]),
    new_device: Schema.Boolean
  }),
  Schema.TaggedStruct("eligibility_answered", { answer: Schema.Literals(["eligible", "us_person"]) }),

  // Funding
  Schema.TaggedStruct("deposit_detected", { usd: Usd, usd_bucket: UsdBucket, is_first: Schema.Boolean }),
  Schema.TaggedStruct("first_funded", { usd_bucket: UsdBucket, hours_since_signup: Seconds }),
  Schema.TaggedStruct("withdrawal_requested", { usd_bucket: UsdBucket }),
  Schema.TaggedStruct("withdrawal_sent", { usd_bucket: UsdBucket }),
  Schema.TaggedStruct("withdrawal_failed", { usd_bucket: UsdBucket, reason: Schema.String }),
  Schema.TaggedStruct("faucet_minted", { usd: Usd }),
  // Plans: a payment landed (its plan, how long and what it cost), a larger plan began, a paid plan ran out.
  Schema.TaggedStruct("plan_paid", {
    plan: Schema.Literals(["plus", "pro"]),
    period: Schema.Literals(["month", "year"]),
    usd: Usd
  }),
  Schema.TaggedStruct("plan_upgraded", {
    from: Schema.Literals(["free", "plus", "pro"]),
    to: Schema.Literals(["plus", "pro"])
  }),
  Schema.TaggedStruct("plan_lapsed", { plan: Schema.Literals(["plus", "pro"]) }),
  Schema.TaggedStruct("faucet_refused", { usd: Usd, reason: Schema.Literals(["daily_limit", "failed"]) }),

  // Market and trading
  Schema.TaggedStruct("quote_requested", { symbol: Schema.String, side: Side, usd_bucket: UsdBucket }),
  Schema.TaggedStruct("quote_failed", {
    symbol: Schema.String,
    side: Side,
    usd_bucket: UsdBucket,
    reason: Schema.String
  }),
  Schema.TaggedStruct("trade_signed", { symbol: Schema.String, side: Side, usd_bucket: UsdBucket }),
  Schema.TaggedStruct("trade_filled", {
    symbol: Schema.String,
    side: Side,
    usd: Usd,
    usd_bucket: UsdBucket,
    source: TradeSource,
    executor: Executor,
    agent_id: Schema.NullOr(Schema.String),
    automation_id: Schema.NullOr(Schema.String),
    batch_id: Schema.NullOr(Schema.String),
    slippage_bps: Schema.Finite,
    fee_usd: Usd,
    /** What it paid bluechip, and at what rate. */
    bluechip_fee_usd: Usd,
    fee_bps: Schema.Int,
    /** The route it took: one venue, or `split` across two. */
    venue: Schema.NullOr(Schema.Union([Venue, Schema.Literal("split")])),
    route_choice: Schema.NullOr(Choice),
    gas_sponsored: Schema.Boolean,
    is_first: Schema.Boolean,
    seconds_to_fill: Seconds
  }),
  Schema.TaggedStruct("trade_failed", {
    symbol: Schema.String,
    side: Side,
    source: TradeSource,
    reason: Schema.Literals(["reverted", "bundler", "expired", "rejected"])
  }),

  // Agents
  Schema.TaggedStruct("agent_created", {
    template: Schema.String,
    policies: Schema.Array(Schema.String),
    venues: Schema.Array(Venue),
    ...AgentShape,
    max_per_trade_bucket: UsdBucket,
    daily_budget_bucket: UsdBucket,
    stocks_count: Count
  }),
  Schema.TaggedStruct("agent_locked", {
    template: Schema.String,
    policies: Schema.Array(Schema.String),
    venues: Schema.Array(Venue),
    ...AgentShape,
    is_first: Schema.Boolean,
    seconds_from_created: Seconds
  }),
  Schema.TaggedStruct("agent_lock_failed", { reason: Schema.String }),
  agentLifecycle("agent_paused"),
  agentLifecycle("agent_resumed"),
  agentLifecycle("agent_renewed"),
  agentLifecycle("agent_changed"),
  agentLifecycle("agent_removed"),
  agentLifecycle("agent_expired"),
  // A session landed on newer contracts than the one it replaced.
  Schema.TaggedStruct("agent_moved", {
    template: Schema.String,
    from_version: Schema.String,
    to_version: Schema.String
  }),

  // Intents and approvals
  Schema.TaggedStruct("intent_created", {
    source: TradeSource,
    executor: Executor,
    agent_id: Schema.NullOr(Schema.String),
    automation_id: Schema.NullOr(Schema.String),
    batched: Schema.Boolean,
    legs: Count
  }),
  Schema.TaggedStruct("intent_decided", {
    decision: Schema.Literals(["passes", "over_largest_trade", "asks_you", "refused", "waits", "limited", "switched"]),
    policy: Schema.NullOr(Schema.String),
    /** A refusal's kind and the guard's or rule's error, when it was refused. */
    refusal_kind: Schema.NullOr(RefusalKind),
    error: Schema.NullOr(Schema.String),
    wait_reason: Schema.NullOr(Schema.String),
    entitlement: Schema.NullOr(Schema.String)
  }),
  Schema.TaggedStruct("intent_ended", {
    outcome: Schema.Literals(["filled", "blocked", "declined", "expired", "failed", "cancelled"]),
    source: TradeSource,
    executor: Executor,
    seconds: Seconds
  }),
  Schema.TaggedStruct("approval_requested", { reason: Schema.String, usd_bucket: UsdBucket, source: TradeSource }),
  Schema.TaggedStruct("approval_signed", { seconds_to_resolve: Seconds, surface: Surface }),
  Schema.TaggedStruct("approval_declined", { seconds_to_resolve: Seconds, surface: Surface }),
  Schema.TaggedStruct("approval_expired", { seconds_to_resolve: Seconds }),

  // Automations
  Schema.TaggedStruct("automation_created", {
    trigger: Schema.String,
    action: Schema.String,
    conditions: Schema.Array(Schema.String),
    created_by: Schema.Literals(["you", "assistant"]),
    for: Schema.Literals(["you", "agent"])
  }),
  Schema.TaggedStruct("automation_fired", {
    trigger: Schema.String,
    action: Schema.String,
    outcome: Schema.Literals(["proposed", "asked", "notified", "failed"]),
    legs: Count
  }),
  /** Why: the condition that failed, `nothing_to_trade`, `limited`, `switched` or `agent_paused`. */
  Schema.TaggedStruct("automation_skipped", { trigger: Schema.String, reason: Schema.String }),
  Schema.TaggedStruct("automation_paused", { trigger: Schema.String, by: Schema.String }),
  Schema.TaggedStruct("automation_deleted", { trigger: Schema.String, by: Schema.String }),
  Schema.TaggedStruct("judgment_made", {
    preset: Schema.String,
    verdict: Schema.String,
    confidence_bucket: Schema.Literals(["low", "medium", "high"])
  }),

  // Gas, plans and exports
  Schema.TaggedStruct("gas_mode_changed", { from: GasMode, to: GasMode }),
  Schema.TaggedStruct("limit_reached", { entitlement: Schema.String, limit: Schema.Finite }),
  Schema.TaggedStruct("export_created", {
    kind: ExportKind,
    format: ExportFormat,
    outcome: Schema.Literals(["ready", "failed"])
  }),
  Schema.TaggedStruct("feedback_given", {
    source: FeedbackSource,
    kind: FeedbackKind,
    rating: Schema.Literals(["up", "down", "none"])
  }),

  // Assistant
  Schema.TaggedStruct("conversation_started", { surface: Surface, has_agent: Schema.Boolean }),
  Schema.TaggedStruct("message_sent", { surface: Surface, conversation_id: Schema.String, turn_index: Count }),
  Schema.TaggedStruct("tool_called", {
    tool: Schema.String,
    risk: Schema.String,
    outcome: Schema.Literals(["ok", "error", "refused"]),
    conversation_id: Schema.String
  }),
  Schema.TaggedStruct("card_shown", { kind: Schema.String, conversation_id: Schema.String, surface: Surface }),
  Schema.TaggedStruct("card_confirmed", { kind: Schema.String, conversation_id: Schema.String, surface: Surface }),
  Schema.TaggedStruct("card_dismissed", { kind: Schema.String, conversation_id: Schema.String, surface: Surface }),
  // A card answered after it ran out: nothing was applied.
  Schema.TaggedStruct("card_expired", { kind: Schema.String, conversation_id: Schema.String, surface: Surface }),
  // An agent's trades the assistant proposed in a turn that read text from outside bluechip: they wait for approval.
  Schema.TaggedStruct("assistant_trade_held", { source: Schema.Literals(["webSearch", "journal"]) }),
  Schema.TaggedStruct("assistant_error", { kind: Schema.Literals(["budget_spent", "model_error", "tool_error"]) }),
  Schema.TaggedStruct("memory_saved", { source: Schema.Literals(["assistant", "you"]) }),
  Schema.TaggedStruct("memory_deleted", { source: Schema.Literals(["assistant", "you"]) }),

  // Notifications and channels
  Schema.TaggedStruct("notification_sent", { kind: Schema.String, channel: Schema.String, severity: Schema.String }),
  Schema.TaggedStruct("notification_action", {
    kind: Schema.String,
    action: Schema.Literals(["review", "pause_all", "cancel_recovery"]),
    surface: Schema.Literals(["web", "push", "telegram"])
  }),
  Schema.TaggedStruct("push_enabled", {}),
  Schema.TaggedStruct("push_disabled", {}),
  Schema.TaggedStruct("telegram_linked", {}),
  Schema.TaggedStruct("telegram_unlinked", {}),
  // A code sent from a chat already linked: refused until it is unlinked, so a chat never moves account silently.
  Schema.TaggedStruct("telegram_link_refused", {}),
  Schema.TaggedStruct("telegram_message", {
    kind: Schema.Literals(["text", "command", "button"]),
    command: Schema.NullOr(Schema.String)
  }),

  // Security
  Schema.TaggedStruct("passkey_added", { count_after: Count }),
  Schema.TaggedStruct("passkey_removed", { count_after: Count }),
  Schema.TaggedStruct("recovery_key_added", { by: Schema.Literals(["device", "telegram", "guard"]) }),
  Schema.TaggedStruct("recovery_started", { by: Schema.Literals(["device", "telegram", "guard"]) }),
  Schema.TaggedStruct("recovery_cancelled", { by: Schema.Literals(["device", "telegram", "guard"]) }),
  Schema.TaggedStruct("recovery_completed", { by: Schema.Literals(["device", "telegram", "guard"]) }),
  Schema.TaggedStruct("device_signed_out", { scope: Schema.Literals(["one", "others"]) }),

  // Names under bchip.eth (never the handle: it's a name)
  Schema.TaggedStruct("name_claimed", {}),
  Schema.TaggedStruct("name_changed", {}),
  Schema.TaggedStruct("name_released", {}),
  Schema.TaggedStruct("name_on_base", {}),
  Schema.TaggedStruct("profile_published", { public: Schema.Boolean, allocation: Schema.Boolean }),
  Schema.TaggedStruct("agent_named", { chosen: Schema.Boolean }),
  Schema.TaggedStruct("agent_made_public", { public: Schema.Boolean }),
  Schema.TaggedStruct("agent_copied", {}),
  Schema.TaggedStruct("agent_listed", { at_lock: Schema.Boolean })
] as const

/**
 * An event the server sends.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ServerEvent = Schema.Union(SERVER_EVENTS)

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type ServerEvent = typeof ServerEvent.Type
