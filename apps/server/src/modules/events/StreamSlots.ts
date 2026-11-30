// How many live streams each user has open, across every `api` process: a slot per stream in Valkey (a sorted set per
// user, scored by when it expires), renewed while the stream lives, so a process that dies without closing its streams
// stops counting them within `SLOT_SECONDS`.
import { TooManyStreams } from "@bluechip/domain/Errors"
import type { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

/** The most streams a user may have open at once. */
export const MAX_STREAMS = 10

/** How long a slot lasts unless renewed; it's renewed every third of that. */
export const SLOT_SECONDS = 30

/** One stream's slot, renewed until it's given back. */
export interface StreamSlot {
  readonly release: Effect.Effect<void>
}

/** Opens and closes users' stream slots. */
export class StreamSlots extends Context.Service<StreamSlots, {
  /**
   * Takes one of `userId`'s slots, renewed until it's released (when the stream ends); fails
   * `TooManyStreams` when all are taken. With Valkey down, the stream opens uncounted.
   */
  readonly take: (userId: UserId) => Effect.Effect<StreamSlot, TooManyStreams>
}>()("@bluechip/server/StreamSlots") {
  static readonly layer = Layer.effect(
    StreamSlots,
    Effect.gen(function*() {
      const redis = yield* Redis.Redis
      const now = Effect.sync(() => Math.floor(Date.now() / 1000))

      const take = Effect.fnUntraced(function*(userId: UserId) {
        const key = `${VALKEY_PREFIX}streams:${userId}`
        const slot = crypto.randomUUID()
        const counted = yield* Effect.gen(function*() {
          const at = yield* now
          yield* redis.send("ZREMRANGEBYSCORE", key, "-inf", String(at))
          const open = Number(yield* redis.send<number>("ZCARD", key))
          if (open >= MAX_STREAMS) return false
          yield* redis.send("ZADD", key, String(at + SLOT_SECONDS), slot)
          yield* redis.send("EXPIRE", key, String(SLOT_SECONDS * 2))
          return true
        }).pipe(
          Effect.catchTag(
            "RedisError",
            (error) => Effect.as(Effect.logWarning("Stream slots unavailable: a stream opened uncounted", error), null)
          )
        )
        if (counted === false) return yield* new TooManyStreams({ limit: MAX_STREAMS })
        if (counted === null) return { release: Effect.void }

        // The stream outlives the request's handler: its renewal runs apart, until the slot is given back.
        const renewal = yield* Effect.flatMap(now, (at) => redis.send("ZADD", key, String(at + SLOT_SECONDS), slot))
          .pipe(
            Effect.ignore,
            Effect.delay(`${SLOT_SECONDS / 3} seconds`),
            Effect.forever,
            Effect.forkDetach
          )
        return { release: Effect.andThen(Fiber.interrupt(renewal), Effect.ignore(redis.send("ZREM", key, slot))) }
      })

      return StreamSlots.of({ take })
    })
  )
}
