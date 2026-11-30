// The hub every live event goes through, shared by every process over Valkey: an event published inside a
// transaction leaves once it commits (and never if it rolls back), since pages refetch on hearing of it; each process
// subscribes once to the `live` channel and hands each event to its own open streams (only events for everyone, or for
// their own user) and to the server's own listeners. Live events are a wake-up, not the record: one lost while Valkey
// reconnects is read again from the event log when the stream reconnects.
import { LiveEvent } from "@bluechip/domain/Events"
import { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as PubSub from "effect/PubSub"
import * as Queue from "effect/Queue"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SqlClient from "effect/sql/SqlClient"
import * as Stream from "effect/Stream"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"

/** An event and who it is for: `null` for everyone (prices), a user for their own money and state. */
const Delivery = Schema.Struct({ event: LiveEvent, to: Schema.NullOr(UserId) })

type Delivery = typeof Delivery.Type

/** The channel every process publishes to and listens on. */
export const LIVE_CHANNEL = `${VALKEY_PREFIX}live`

const make = (
  sql: SqlClient.SqlClient,
  publishDelivery: (delivery: Delivery) => Effect.Effect<void>,
  hub: PubSub.PubSub<Delivery>
) =>
  LiveEvents.of({
    publish: (event, to) => sql.afterCommit(publishDelivery({ event, to: to ?? null })),
    subscribe: (user) =>
      Effect.map(PubSub.subscribe(hub), (subscription) =>
        Stream.fromSubscription(subscription).pipe(
          Stream.filter((delivery) => delivery.to === null || delivery.to === user),
          Stream.map((delivery) => delivery.event)
        )),
    subscribeAll: Effect.map(
      PubSub.subscribe(hub),
      (subscription) =>
        Stream.fromSubscription(subscription).pipe(
          Stream.map((delivery) => ({ event: delivery.event, to: delivery.to ?? undefined }))
        )
    )
  })

/** The live events every process sees. */
export class LiveEvents extends Context.Service<LiveEvents, {
  /**
   * Sends `event` to every stream, or only to `to`'s streams, in every process: at once, or inside a transaction once
   * it commits.
   */
  readonly publish: (event: LiveEvent, to?: UserId) => Effect.Effect<void>
  /**
   * Subscribes now (for the scope) to the events `user` may see: every event this process receives after this
   * returns is in the stream.
   */
  readonly subscribe: (user: UserId) => Effect.Effect<Stream.Stream<LiveEvent>, never, Scope.Scope>
  /** Subscribes now (for the scope) to every event and who it is for: what the server itself reacts to. */
  readonly subscribeAll: Effect.Effect<
    Stream.Stream<{ readonly event: LiveEvent; readonly to: UserId | undefined }>,
    never,
    Scope.Scope
  >
}>()("@bluechip/server/LiveEvents") {
  /** Over Valkey's `live` channel. */
  static readonly layer = Layer.effect(
    LiveEvents,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const redis = yield* Redis.Redis
      const hub = yield* PubSub.unbounded<Delivery>()
      const codec = Schema.fromJsonString(Schema.toCodecJson(Delivery))
      const encode = Schema.encodeEffect(codec)
      const decode = Schema.decodeUnknownEffect(codec)

      // One subscription per process, made before the layer is built, so an event published once it is has a
      // listener. A message that doesn't decode (another release's event) is skipped; a subscription that fails is
      // made again.
      const listen = (messages: Queue.Dequeue<Redis.RedisMessage, Redis.RedisError>) =>
        Queue.take(messages).pipe(
          Effect.flatMap((message) => decode(message.message)),
          Effect.flatMap((delivery) => PubSub.publish(hub, delivery)),
          Effect.catchTag(
            "SchemaError",
            (error) => Effect.logWarning("Skipped a live event that didn't decode", error)
          ),
          Effect.forever
        )
      const resubscribe = Effect.scoped(Effect.flatMap(redis.subscribe(LIVE_CHANNEL), listen)).pipe(
        Effect.tapError((error) => Effect.logWarning("Live events' subscription dropped", error)),
        Effect.retry(Schedule.spaced("1 second"))
      )
      const first = yield* redis.subscribe(LIVE_CHANNEL)
      yield* listen(first).pipe(Effect.catch(() => resubscribe), Effect.forkScoped)

      return make(
        sql,
        (delivery) =>
          encode(delivery).pipe(
            Effect.flatMap((message) => redis.send("PUBLISH", LIVE_CHANNEL, message)),
            Effect.catch((error) => Effect.logWarning("Couldn't publish a live event", error))
          ),
        hub
      )
    })
  )

  /** Within this process only, for tests of what publishes or listens. */
  static readonly layerMemory = Layer.effect(
    LiveEvents,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const hub = yield* PubSub.unbounded<Delivery>()
      return make(sql, (delivery) => PubSub.publish(hub, delivery).pipe(Effect.asVoid), hub)
    })
  )
}
