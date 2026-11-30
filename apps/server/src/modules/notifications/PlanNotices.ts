// The plan's notifications, from the event log: a limit reached (`LimitReached`) told once a day per limit, and the
// month's sponsored gas past 80% (from each sponsored `GasPaid`) told once a month. The drafts' dedupe keys make
// replays and repeats one notification.
import type { UserId } from "@bluechip/domain/Ids"
import { notificationOfLimit, notificationOfSponsorship } from "@bluechip/domain/notifications/PlanDrafts"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { type Consumer, EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { NotificationFanout } from "./Fanout.ts"
import { NotificationOutbox } from "./Outbox.ts"

/** The consumer group that tells the plan's notices. */
export const PLAN_NOTICES_GROUP = "planNotices"

/** Limits reached and sponsored gas running low, as notifications. */
export const planNoticesConsumer: Consumer<NotificationOutbox | NotificationFanout | Entitlements> = {
  group: PLAN_NOTICES_GROUP,
  types: ["LimitReached", "GasPaid"],
  handle: Effect.fnUntraced(function*(envelope) {
    if (envelope.userId === null) return
    const userId = envelope.userId as UserId
    const outbox = yield* NotificationOutbox
    const iso = DateTime.formatIso(envelope.at)
    const { event } = envelope

    // Written to the outbox, then fanned out at once: nothing else is published live for these to wake it.
    const fanout = yield* NotificationFanout
    if (event._tag === "LimitReached") {
      yield* outbox.notify(notificationOfLimit(event, iso.slice(0, 10)), userId)
      yield* fanout.drain({ userId })
      return
    }
    if (event._tag !== "GasPaid" || event.payer !== "sponsored") return
    const entitlements = yield* Entitlements
    const draft = notificationOfSponsorship({
      usedUsd: yield* entitlements.used(userId, "gas.sponsoredUsd"),
      limitUsd: yield* entitlements.limitOf(userId, "gas.sponsoredUsdPerMonth")
    }, iso.slice(0, 7))
    if (draft === undefined) return
    yield* outbox.notify(draft, userId)
    yield* fanout.drain({ userId })
  })
}

/** The consumer, for the scope of the layer. */
export const PlanNoticesLive = EventConsumers.consume(planNoticesConsumer)
