// How many of something go at once, across every runner: a slot per holder in Valkey (a sorted set per key, scored by
// when the slot lapses), taken atomically (a script) so two runners can't both take the last. A holder that dies
// frees its slot when it lapses. With Valkey down, slots aren't counted: what they guard goes through.
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schedule from "effect/Schedule"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"

const TAKE = `
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", ARGV[1])
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[4]) then return 0 end
redis.call("ZADD", KEYS[1], ARGV[2], ARGV[3])
redis.call("EXPIRE", KEYS[1], ARGV[5])
return 1
`

/** A kind of slot: how many go at once, and how long a slot lasts (longer than what it guards ever takes). */
export interface SlotKind {
  readonly name: string
  readonly max: number
  readonly lasts: Duration.Input
}

/** Slots in Valkey. */
export class Slots extends Context.Service<Slots, {
  /** Runs `effect` in one of `key`'s slots of `kind`, looking for a free one every second until there is. */
  readonly within: <A, E, R>(kind: SlotKind, key: string, effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /** As `within`, giving up after `wait` with `Option.none()`. */
  readonly tryWithin: <A, E, R>(
    kind: SlotKind,
    key: string,
    effect: Effect.Effect<A, E, R>,
    wait: Duration.Input
  ) => Effect.Effect<Option.Option<A>, E, R>
}>()("@bluechip/server/Slots") {
  static readonly layer = Layer.effect(
    Slots,
    Effect.gen(function*() {
      const redis = yield* Redis.Redis

      // Takes one of `key`'s slots of `kind`, looking every second; `undefined` when it gave up after `wait`.
      const take = Effect.fnUntraced(function*(kind: SlotKind, key: string, wait: Duration.Input | undefined) {
        const set = `${VALKEY_PREFIX}slots:${kind.name}:${key}`
        const slot = crypto.randomUUID()
        const seconds = Math.ceil(Duration.toSeconds(Duration.fromInputUnsafe(kind.lasts)))
        const once = Effect.suspend(() => {
          const at = Math.floor(Date.now() / 1000)
          return redis.send<number>(
            "EVAL",
            TAKE,
            "1",
            set,
            String(at),
            String(at + seconds),
            slot,
            String(kind.max),
            String(seconds * 2)
          )
        }).pipe(
          Effect.map((taken) => Number(taken) === 1),
          Effect.catchTag(
            "RedisError",
            (error) => Effect.as(Effect.logWarning(`Slots unavailable: ${kind.name} went uncounted`, error), true)
          )
        )

        const waiting = once.pipe(Effect.repeat({ until: (taken) => taken, schedule: Schedule.spaced("1 second") }))
        const taken = wait === undefined ?
          yield* waiting :
          yield* waiting.pipe(Effect.timeoutOrElse({ duration: wait, orElse: () => Effect.succeed(false) }))
        return taken ? Effect.ignore(redis.send("ZREM", set, slot)) : undefined
      })

      const within = <A, E, R>(kind: SlotKind, key: string, effect: Effect.Effect<A, E, R>) =>
        Effect.flatMap(take(kind, key, undefined), (free) => effect.pipe(Effect.ensuring(free!)))

      const tryWithin = <A, E, R>(kind: SlotKind, key: string, effect: Effect.Effect<A, E, R>, wait: Duration.Input) =>
        Effect.flatMap(
          take(kind, key, wait),
          (free) => free === undefined ? Effect.succeedNone : Effect.asSome(effect.pipe(Effect.ensuring(free)))
        )

      return Slots.of({ within, tryWithin })
    })
  )
}
