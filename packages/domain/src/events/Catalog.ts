/**
 * The event log's catalog: every event any feature writes, in the transaction of the change it tells, one module per
 * area. A type's schema only grows (new optional fields); a breaking change is a new type. Projections (activity,
 * notifications, the ledger's inputs, live events) are built from these and can be rebuilt by replaying them.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Address, EventId, UserId } from "../Ids.ts"
import { AccountEvents } from "./Account.ts"
import { AgentEvents } from "./Agents.ts"
import { AutomationEvents } from "./Automations.ts"
import { ChainEvents } from "./Chain.ts"
import { MoneyEvents } from "./Money.ts"
import { PlanEvents } from "./Plans.ts"
import { TradingEvents } from "./Trading.ts"

/**
 * Every area's events, by type. A type listed by two areas is a mistake the catalog's test refuses.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AREAS = {
  trading: TradingEvents,
  agents: AgentEvents,
  account: AccountEvents,
  money: MoneyEvents,
  automations: AutomationEvents,
  plans: PlanEvents,
  chain: ChainEvents
} as const

/**
 * One event of the log, tagged by its type.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const DomainEvent = Schema.TaggedUnion({
  ...TradingEvents,
  ...AgentEvents,
  ...AccountEvents,
  ...MoneyEvents,
  ...AutomationEvents,
  ...PlanEvents,
  ...ChainEvents
}).annotate({ identifier: "@bluechip/domain/events/Catalog/DomainEvent" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type DomainEvent = typeof DomainEvent.Type

/**
 * An event's type name.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type EventType = DomainEvent["_tag"]

/**
 * An event as the log stores it: its id (UUIDv7), whose (the user and account; `null` for bluechip's own, as a switch),
 * the event, what caused it (an earlier event) and the work it belongs to (a request, an automation run, a
 * conversation), its trace, and when.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class EventEnvelope extends Schema.Class<EventEnvelope>("@bluechip/domain/events/Catalog/EventEnvelope")({
  id: EventId,
  userId: Schema.NullOr(UserId),
  account: Schema.NullOr(Address),
  event: DomainEvent,
  causationId: Schema.NullOr(EventId),
  correlationId: Schema.NullOr(Schema.String),
  traceId: Schema.NullOr(Schema.String),
  at: Schema.DateTimeUtc
}) {}
