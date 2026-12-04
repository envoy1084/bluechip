/**
 * What an event changes on a person's screens, by area: the stream tells the web app which areas to read again
 * (`Changed`, and `Resync` after a reconnect), never the event's payload.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import type { DomainEvent, EventType } from "./Catalog.ts"

/**
 * An area of the app a person's events change.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Area = Schema.Literals(["portfolio", "intents", "agents", "automations", "account", "plan"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Area = typeof Area.Type

const AREAS: Readonly<Record<EventType, ReadonlyArray<Area>>> = {
  IntentCreated: ["intents"],
  IntentDecided: ["intents"],
  IntentRouted: ["intents"],
  IntentSent: ["intents"],
  IntentSettled: ["intents", "portfolio"],
  IntentFailed: ["intents"],
  IntentEnded: ["intents"],
  // Cash held for an intent shows only in the intent itself.
  ReservationHeld: [],
  ReservationReleased: [],
  AgentCreated: ["agents"],
  AgentLocked: ["agents"],
  AgentChanged: ["agents"],
  ForeignSessionFound: ["agents"],
  AgentRenewed: ["agents"],
  AgentPaused: ["agents"],
  AgentResumed: ["agents"],
  AgentRevoked: ["agents"],
  AgentExpired: ["agents"],
  AgentPublished: ["agents"],
  AgentUnpublished: ["agents"],
  AgentCopied: ["agents"],
  AgentListed: ["agents"],
  AccountCreated: ["account"],
  SignedIn: ["account"],
  SignedOut: ["account"],
  OwnerAdded: ["account"],
  OwnerRemoved: ["account"],
  RecoveryKeyAdded: ["account"],
  RecoveryKeyRemoved: ["account"],
  RecoveryRequested: ["account"],
  RecoveryCancelled: ["account"],
  RecoveryCompleted: ["account"],
  ChannelLinked: ["account"],
  ChannelUnlinked: ["account"],
  NameClaimed: ["account"],
  NameChanged: ["account"],
  NameReleased: ["account"],
  PrimaryNameSet: ["account"],
  ProfilePublished: ["account"],
  ProfileUpdated: ["account"],
  ProfileHidden: ["account"],
  // Nothing on a user's screens shows it.
  FeedbackGiven: [],
  DepositReceived: ["portfolio"],
  WithdrawalSent: ["portfolio"],
  WithdrawalConfirmed: ["portfolio"],
  WithdrawalFailed: ["portfolio"],
  BalanceUnexplained: ["portfolio"],
  AutomationSaved: ["automations"],
  AutomationPaused: ["automations"],
  AutomationRemoved: ["automations"],
  AutomationRan: ["automations"],
  AutomationSkipped: ["automations"],
  PlanAssigned: ["plan"],
  PlanPaid: ["plan"],
  OverrideSet: ["plan"],
  OverrideRemoved: ["plan"],
  LimitReached: ["plan"],
  // Everyone's: a switch is bluechip's own, read from the plan's page.
  SwitchChanged: [],
  GasPaid: ["portfolio"],
  TransferSeen: ["portfolio"],
  UserOperationIncluded: ["intents"],
  RecoveryOnchain: ["account"],
  // The reverted fact's areas aren't in this event: money is the one a reorg can change on screen.
  ChainFactReverted: ["portfolio"]
}

/**
 * The areas `events` change, each once, in the catalog's order of areas.
 *
 * **Example** (A trade settling, then an agent paused)
 *
 * ```ts import.meta.vitest
 * import { areasOf } from "@bluechip/domain/events/Areas"
 *
 * areasOf([{ _tag: "IntentSettled" }, { _tag: "AgentPaused" }] as never) // => ["portfolio", "intents", "agents"]
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const areasOf = (events: ReadonlyArray<Pick<DomainEvent, "_tag">>): ReadonlyArray<Area> => {
  const touched = new Set(events.flatMap((event) => AREAS[event._tag]))
  return Area.literals.filter((area) => touched.has(area))
}
