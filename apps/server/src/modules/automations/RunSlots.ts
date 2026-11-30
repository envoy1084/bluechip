// How many of a user's automation runs go at once, across every runner: a slot per run in Valkey (a sorted set per user,
// scored by when it expires), taken atomically (a script) so two runners can't both take the last. A run waits for a
// slot rather than being skipped; a runner that dies mid-run frees its slot when it expires. With Valkey down, runs go
// uncounted.
import type { UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Schedule from "effect/Schedule"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

/** The most runs of one user at once. */
export const RUNS_AT_ONCE = 2

// Longer than a run takes (its conditions, plan and intents' creation), so a live run's slot never lapses.
const SLOT_SECONDS = 300

const TAKE = `
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", ARGV[1])
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[4]) then return 0 end
redis.call("ZADD", KEYS[1], ARGV[2], ARGV[3])
redis.call("EXPIRE", KEYS[1], ARGV[5])
return 1
`

/** Users' run slots. */
export class RunSlots extends Context.Service<RunSlots, {
  /** Runs `run` in one of the user's slots, waiting (checking every second) for one to free. */
  readonly within: <A, E, R>(userId: UserId, run: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}>()("@bluechip/server/RunSlots") {
  static readonly layer = Layer.effect(
    RunSlots,
    Effect.gen(function*() {
      const redis = yield* Redis.Redis

      const within = Effect.fnUntraced(function*<A, E, R>(userId: UserId, run: Effect.Effect<A, E, R>) {
        const key = `${VALKEY_PREFIX}runs:${userId}`
        const slot = crypto.randomUUID()
        const take = Effect.suspend(() => {
          const at = Math.floor(Date.now() / 1000)
          return redis.send<number>(
            "EVAL",
            TAKE,
            "1",
            key,
            String(at),
            String(at + SLOT_SECONDS),
            slot,
            String(RUNS_AT_ONCE),
            String(SLOT_SECONDS * 2)
          )
        }).pipe(
          Effect.map((taken) => Number(taken) === 1),
          Effect.catchTag(
            "RedisError",
            (error) => Effect.as(Effect.logWarning("Run slots unavailable: a run went uncounted", error), true)
          )
        )
        yield* take.pipe(Effect.repeat({ until: (taken) => taken, schedule: Schedule.spaced("1 second") }))
        return yield* run.pipe(Effect.ensuring(Effect.ignore(redis.send("ZREM", key, slot))))
      })

      return RunSlots.of({ within })
    })
  )
}
