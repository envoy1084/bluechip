// Live events from the event log: each of a user's events, once committed, tells their open streams which areas to
// read again (`Changed`, with the event's id, which a stream reconnecting after it starts from).
import { LiveEvent } from "@bluechip/domain/Events"
import { areasOf } from "@bluechip/domain/events/Areas"
import * as Effect from "effect/Effect"
import { type Consumer, EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"

/** The consumer group live fanout reads as. */
export const LIVE_GROUP = "live"

/** The consumer: every event of a user's that changes an area. */
export const liveConsumer: Consumer<LiveEvents> = {
  group: LIVE_GROUP,
  types: "all",
  handle: Effect.fnUntraced(function*(envelope) {
    const areas = areasOf([envelope.event])
    if (envelope.userId === null || areas.length === 0) return
    const live = yield* LiveEvents
    yield* live.publish(LiveEvent.cases.Changed.make({ eventId: envelope.id, areas }), envelope.userId)
  })
}

/** Live fanout, in the background. */
export const LiveFanoutLive = EventConsumers.consume(liveConsumer)
