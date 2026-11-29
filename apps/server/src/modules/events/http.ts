import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import { heartbeatInterval, LiveEvent } from "@bluechip/domain/Events"
import { Area, areasOf } from "@bluechip/domain/events/Areas"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Stream from "effect/Stream"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { HttpActiveStreams, record } from "../../platform/telemetry/Metrics.ts"
import { StreamSlots } from "./StreamSlots.ts"

/** The most missed events a reconnect reads to say what changed; past it, every area is read again. */
const CATCH_UP_LIMIT = 1000

export const EventsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "events",
  Effect.fn(function*(handlers) {
    const live = yield* LiveEvents
    const log = yield* EventLog
    const slots = yield* StreamSlots
    // Streams open on this server, for `http.server.active_streams` (the stream itself is never traced).
    let open = 0
    const opened = (change: 1 | -1) =>
      Effect.suspend(() => record(HttpActiveStreams, open += change, { "http.route": "/api/events" }))

    return handlers.handleAll({
      watch: Effect.fn(function*({ query }) {
        const user = yield* CurrentUser
        const heartbeats = Stream.tick(heartbeatInterval).pipe(
          Stream.zipWithIndex,
          Stream.mapEffect(([, sequence]) =>
            Effect.map(DateTime.now, (at): LiveEvent => LiveEvent.cases.Heartbeat.make({ at, sequence }))
          )
        )

        // The slot is the stream's: taken before it opens, so the 11th is refused, and given back when it ends.
        const slot = yield* slots.take(user.id)
        return Stream.unwrap(Effect.gen(function*() {
          // Subscribed before the missed events are read: nothing published between them is lost.
          const events = yield* live.subscribe(user.id)
          const resync = query.after === undefined ? Stream.empty : Stream.fromEffect(
            Effect.map(
              log.read({ userId: user.id, after: query.after, limit: CATCH_UP_LIMIT }),
              (missed) =>
                LiveEvent.cases.Resync.make({
                  areas: missed.length === CATCH_UP_LIMIT
                    ? Area.literals
                    : areasOf(missed.map((envelope) => envelope.event))
                })
            )
          )
          return Stream.concat(resync, Stream.merge(heartbeats, events))
        })).pipe(
          Stream.onStart(opened(1)),
          Stream.ensuring(Effect.andThen(opened(-1), slot.release))
        )
      })
    })
  })
)
