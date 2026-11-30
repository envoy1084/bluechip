/**
 * Live events, streamed to the web app over Server-Sent Events. Pages load with normal requests, then events update
 * them; after a reconnect the client refetches, so a missed event never leaves stale data.
 *
 * @since 0.0.0
 */
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import { Agent } from "./agents/Agent.ts"
import { AutomationRun } from "./automations/Run.ts"
import { Area } from "./events/Areas.ts"
import { EventId } from "./Ids.ts"
import { Intent } from "./intents/Intent.ts"
import { MarketPrice } from "./market/Market.ts"
import { Notification } from "./notifications/Notification.ts"
import { Transfer } from "./portfolio/Transfer.ts"
import { Trade } from "./trading/Trade.ts"

/**
 * How often the server sends a `Heartbeat`. A client that hears nothing for a few intervals treats the connection as
 * dropped: proxies can keep a dead stream open without ever closing it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const heartbeatInterval = Duration.seconds(5)

/**
 * Every live event. Features add their cases here (`PriceTick`, `PortfolioChanged`, …).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const LiveEvent = Schema.TaggedUnion({
  /** Sent every few seconds, so the client can show that the stream is alive. */
  Heartbeat: { at: Schema.DateTimeUtc, sequence: Schema.Int },
  /** Market prices that changed since the last tick. */
  PriceTick: { prices: Schema.Array(MarketPrice) },
  /** One of the user's withdrawals changed status (only sent to its owner). */
  TransferUpdated: { transfer: Transfer },
  /** One of the user's trades changed status (only sent to its owner). */
  TradeUpdated: { trade: Trade },
  /**
   * One of the user's agents changed: its status, limits or pause (only sent to its owner). `change` names the changes
   * notifications tell: you paused it, or a renewal landed.
   */
  AgentChanged: { agent: Agent, change: Schema.optionalKey(Schema.Literals(["paused", "renewed"])) },
  /** One of the user's intents changed: decided, waiting, sent, filled, approved, blocked… (only sent to its owner). */
  IntentChanged: { intent: Intent },
  /** The user's balances changed: refetch the portfolio (only sent to its owner). */
  PortfolioChanged: {},
  /** One of the user's automations ended a run (only sent to its owner). */
  AutomationRan: { run: AutomationRun, automationName: Schema.String },
  /** A new notification in the user's center (only sent to its owner). */
  NotificationAdded: { notification: Notification },
  /** The user's passkeys, devices or recovery changed: refetch them (only sent to its owner). */
  AccountChanged: {},
  /** One of the user's events, from the event log: read these areas again (only sent to its owner). */
  Changed: { eventId: EventId, areas: Schema.Array(Area) },
  /** After a reconnect: the areas the events missed meanwhile changed, to read again (only sent to its owner). */
  Resync: { areas: Schema.Array(Area) }
}).annotate({ identifier: "@bluechip/domain/Events/LiveEvent" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type LiveEvent = typeof LiveEvent.Type
