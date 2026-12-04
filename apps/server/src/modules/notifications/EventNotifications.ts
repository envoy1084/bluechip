// Notifications from the event log: each event that tells its owner something becomes its draft (the domain's
// drafts, from the event and the record it names), stored once by its dedupe key, so a replayed event makes no second
// notification. Only what time makes (`Reminders`) adds notifications any other way.
import type { Call } from "@bluechip/chain/account/Owners"
import { callHashOf } from "@bluechip/chain/account/Recovery"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { EventEnvelope, EventType } from "@bluechip/domain/events/Catalog"
import type { UserId } from "@bluechip/domain/Ids"
import { Intent, type IntentStatus, transition } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import {
  notificationOfAgent,
  notificationOfChatLink,
  notificationOfIntent,
  notificationOfRun,
  notificationOfTransfer
} from "@bluechip/domain/notifications/Drafts"
import { notificationOfAdjustment } from "@bluechip/domain/notifications/LedgerDrafts"
import type { NotificationDraft } from "@bluechip/domain/notifications/Notification"
import { notificationOfLimit, notificationOfSponsorship } from "@bluechip/domain/notifications/PlanDrafts"
import {
  notificationOfDevice,
  notificationOfForeignSession,
  notificationOfOutsideRecovery,
  notificationOfPasskey,
  notificationOfRecovery,
  notificationOfRecoveryKey
} from "@bluechip/domain/notifications/SecurityDrafts"
import type { CancelledFrom } from "@bluechip/domain/recovery/Recovery"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import { type Consumer, EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { count, EventsSetAside } from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { Sessions } from "../auth/Sessions.ts"
import { AutomationRuns } from "../automations/AutomationRuns.ts"
import { ChannelLinks } from "../channels/ChannelLinks.ts"
import { Transfers } from "../funding/Transfers.ts"
import { IntentStore, toIntent } from "../intents/IntentStore.ts"
import { EnsNames } from "../names/EnsNames.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { RecoveryStore } from "../recovery/RecoveryStore.ts"
import { Notifications } from "./Notifications.ts"

/** The consumer group that makes notifications. */
export const NOTIFICATIONS_GROUP = "notifications"

const TYPES: ReadonlyArray<EventType> = [
  "IntentDecided",
  "IntentSettled",
  "IntentFailed",
  "IntentEnded",
  "AgentPaused",
  "AgentRenewed",
  "SignedIn",
  "ForeignSessionFound",
  "OwnerAdded",
  "OwnerRemoved",
  "RecoveryKeyAdded",
  "RecoveryKeyRemoved",
  "RecoveryRequested",
  "RecoveryCancelled",
  "RecoveryCompleted",
  "RecoveryOnchain",
  "ChannelLinked",
  "ChannelUnlinked",
  "DepositReceived",
  "WithdrawalConfirmed",
  "WithdrawalFailed",
  "BalanceUnexplained",
  "AutomationRan",
  "AutomationSkipped",
  "LimitReached",
  "GasPaid"
]

type Requirements =
  | Notifications
  | IntentStore
  | AgentStore
  | Transfers
  | AutomationRuns
  | Sessions
  | Accounts
  | RecoveryStore
  | ChannelLinks
  | EnsNames
  | Entitlements
  | ChainDeployment

// The status an intent's event moved it to: a decision's, or how it ended.
const statusAfter = (event: EventEnvelope["event"]): IntentStatus | undefined => {
  switch (event._tag) {
    case "IntentDecided":
      return Result.getOrUndefined(transition("deciding", { _tag: "Decided", decision: event.decision }))
    case "IntentSettled":
      return "filled"
    case "IntentFailed":
      return "failed"
    case "IntentEnded":
      return event.how
    default:
      return undefined
  }
}

const draftOf = Effect.fnUntraced(function*(
  envelope: EventEnvelope,
  userId: UserId
): Effect.fn.Return<NotificationDraft | undefined, never, Requirements> {
  const { paper, stocks } = yield* ChainDeployment
  const stock = (symbol: StockSymbol) => stocks.find((listed) => listed.symbol === symbol)?.name ?? symbol
  const { event } = envelope

  switch (event._tag) {
    case "IntentDecided":
    case "IntentSettled":
    case "IntentFailed":
    case "IntentEnded": {
      const status = statusAfter(event)
      const row = yield* (yield* IntentStore).find(event.intentId)
      if (status === undefined || row === undefined) return undefined
      const intent = toIntent(row)
      const agent = intent.agentId === null
        ? undefined
        : yield* (yield* AgentStore).get(intent.agentId as `agent_${string}`)
      const fill = event._tag !== "IntentSettled" || intent.leg.side === "switch" ?
        undefined :
        intent.leg.side === "buy" ?
        { usdc: event.amountIn, shares: event.amountOut } :
        { usdc: event.amountOut, shares: event.amountIn }
      return notificationOfIntent(
        new Intent({ ...intent, status, decision: event._tag === "IntentDecided" ? event.decision : intent.decision }),
        { agent: agent?.name ?? null, stock },
        fill
      )
    }
    case "AgentPaused":
    case "AgentRenewed": {
      const store = yield* AgentStore
      const row = yield* store.get(event.agentId as `agent_${string}`)
      if (row === undefined) return undefined
      return notificationOfAgent(
        yield* store.toAgent(row),
        event._tag === "AgentPaused" ? "paused" : "renewed",
        DateTime.formatIso(envelope.at)
      )
    }
    case "SignedIn": {
      if (event.newDevice !== true) return undefined
      const device = yield* (yield* Sessions).deviceOf(event.sessionId)
      return device === undefined ? undefined : notificationOfDevice({ id: event.sessionId, device })
    }
    case "ForeignSessionFound":
      return notificationOfForeignSession({ permissionId: event.permissionId })
    case "OwnerAdded":
    case "OwnerRemoved": {
      const passkey = yield* (yield* Accounts).passkey(userId, event.passkeyId)
      return Option.isNone(passkey) ? undefined : notificationOfPasskey(passkey.value, event._tag === "OwnerAdded")
    }
    case "RecoveryKeyAdded":
    case "RecoveryKeyRemoved": {
      const stored = yield* (yield* RecoveryStore).key(event.recoveryKeyId)
      return notificationOfRecoveryKey(
        { id: stored.key.id, label: stored.passkey.label },
        event._tag === "RecoveryKeyAdded"
      )
    }
    case "RecoveryRequested":
    case "RecoveryCancelled":
    case "RecoveryCompleted": {
      const request = yield* (yield* RecoveryStore).request(event.recoveryId)
      if (Option.isNone(request)) return undefined
      return notificationOfRecovery(
        request.value,
        event._tag === "RecoveryRequested"
          ? { _tag: "Requested" }
          : event._tag === "RecoveryCompleted"
          ? { _tag: "Completed" }
          : { _tag: "Cancelled", from: event.via as CancelledFrom }
      )
    }
    case "RecoveryOnchain": {
      if (event.kind !== "requested") return undefined
      // A request bluechip made is told by its own `RecoveryRequested`; only one made elsewhere is news.
      const latest = yield* (yield* RecoveryStore).latest(userId)
      const ours = Option.isSome(latest) &&
        (latest.value.status === "requesting" || latest.value.status === "waiting") &&
        (latest.value.calls as ReadonlyArray<Call>).some((call) => callHashOf(call).toLowerCase() === event.callHash)
      return ours ? undefined : notificationOfOutsideRecovery({ txHash: event.txHash, at: envelope.at })
    }
    case "ChannelLinked":
    case "ChannelUnlinked": {
      const link = yield* (yield* ChannelLinks).get(event.linkId)
      if (link === undefined) return undefined
      return notificationOfChatLink(
        link,
        event._tag === "ChannelLinked" ? "linked" : event.blocked ? "blocked" : "unlinked"
      )
    }
    case "DepositReceived": {
      // Told as the chain watch saw it, before reconciliation books its transfer, with its sender's name on Base.
      const from = event.from === undefined
        ? null
        : (yield* (yield* EnsNames).namesOf([event.from]))[event.from.toLowerCase()] ?? null
      return notificationOfTransfer(
        {
          id: `${event.txHash}:${event.logIndex ?? 0}`,
          kind: "deposit",
          status: "confirmed",
          asset: event.asset,
          amount: event.amount
        },
        stock,
        { paper: paper !== null, from }
      )
    }
    case "WithdrawalConfirmed":
    case "WithdrawalFailed": {
      const transfer = yield* (yield* Transfers).get(event.transferId)
      return transfer === undefined ? undefined : notificationOfTransfer(transfer, stock, { paper: paper !== null })
    }
    case "BalanceUnexplained": {
      if (event.adjustmentId === undefined || event.reason === undefined || event.amount === undefined) {
        return undefined
      }
      return notificationOfAdjustment(
        { id: event.adjustmentId, asset: event.asset, amount: event.amount, reason: event.reason },
        event.asset === "USDC" ? "USDC" : stock(event.asset)
      )
    }
    case "AutomationRan":
    case "AutomationSkipped": {
      const found = yield* (yield* AutomationRuns).run(event.runId)
      return found === undefined ? undefined : notificationOfRun(found.run, found.automationName)
    }
    case "LimitReached":
      return notificationOfLimit(event, DateTime.formatIso(envelope.at).slice(0, 10))
    case "GasPaid": {
      if (event.payer !== "sponsored") return undefined
      const entitlements = yield* Entitlements
      return notificationOfSponsorship({
        usedUsd: yield* entitlements.used(userId, "gas.sponsoredUsd"),
        limitUsd: yield* entitlements.limitOf(userId, "gas.sponsoredUsdPerMonth")
      }, DateTime.formatIso(envelope.at).slice(0, 7))
    }
    default:
      return undefined
  }
})

/** Every event worth telling its owner, as a notification. */
export const notificationsConsumer: Consumer<Requirements> = {
  group: NOTIFICATIONS_GROUP,
  types: TYPES,
  handle: Effect.fnUntraced(function*(envelope) {
    if (envelope.userId === null) return
    const userId = envelope.userId as UserId
    const notifications = yield* Notifications
    // A notification never holds up the events behind it: one that can't be drafted, or still can't be stored after
    // a few tries, is set aside with a warning and counted.
    const setAside = (message: string) => (cause: unknown) =>
      Effect.logWarning(message, cause).pipe(
        Effect.annotateLogs({ event: envelope.event._tag, eventId: envelope.id }),
        Effect.andThen(count(EventsSetAside, { group: NOTIFICATIONS_GROUP }))
      )

    const draft = yield* draftOf(envelope, userId).pipe(
      Effect.catchCause((cause) =>
        Effect.as(setAside("A notification couldn't be drafted from its event")(cause), undefined)
      )
    )
    if (draft === undefined) return
    yield* notifications.add(userId, draft).pipe(
      Effect.sandbox,
      Effect.retry({ schedule: Schedule.exponential("100 millis"), times: 2 }),
      Effect.catch(setAside("A notification couldn't be stored"))
    )
  })
}

/** The consumer, for the scope of the layer. */
export const EventNotificationsLive = EventConsumers.consume(notificationsConsumer)
