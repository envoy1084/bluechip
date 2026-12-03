/**
 * Keeps an Anvil on Base's hardfork at the real time. On that hardfork Anvil dates each block 200 ms after its parent
 * (Base's block time) rather than at the wall clock: an idle chain falls behind (about a second every ten with a block
 * every 2 s), a busy one runs ahead. Behind, an agent's operation is bounded to a UTC day the bundler has left, and a
 * recovery's 48 hours count from a time already past.
 *
 * The keeper reads the wall clock and sleeps on it whatever `Clock` the caller runs with: a test's `TestClock` would
 * stop it, while the chain and the bundler keep real time.
 *
 * @since 0.0.0
 */
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import type { Anvil } from "./Anvil.ts"
import type { DevnetError } from "./DevnetError.ts"

/**
 * How often the clock is checked: a chain is at most this far behind the real clock.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const CLOCK_INTERVAL = Duration.millis(500)

const wallClock = Clock.Clock.defaultValue()

/**
 * Moves the next block's time up to the real clock (plus `secondsAhead`) when it is behind, and never back: a clock
 * already ahead (a busy chain, or one a test moved forward) is left as it is.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const alignClock = Effect.fnUntraced(function*(anvil: Anvil["Service"], secondsAhead = 0) {
  // The pending block carries the time Anvil will give the next one, including a time a test has just set.
  const pending = yield* anvil.use("eth_getBlockByNumber", (client) => client.getBlock({ blockTag: "pending" }))
  const target = Math.floor(wallClock.currentTimeMillisUnsafe() / 1000) + secondsAhead
  if (Number(pending.timestamp) < target) yield* anvil.setTime(target)
})

/**
 * A running `keep`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ClockKeeper {
  /**
   * Keeps the chain `seconds` ahead of the real clock from now on, moving it there first. It waits for a check
   * already under way, so that check can't put the clock back behind it.
   */
  readonly moveAhead: (seconds: number) => Effect.Effect<void, DevnetError>
}

/**
 * Aligns `anvil`'s clock every `CLOCK_INTERVAL` for the scope, `secondsAhead` of the real one (behind it when
 * negative: a fork kept at its block's time). A check that fails (the node starting, restarting or
 * stopping) is made again on the next one.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const keep = (anvil: Anvil["Service"], secondsAhead = 0): Effect.Effect<ClockKeeper, never, Scope.Scope> =>
  Effect.gen(function*() {
    const ahead = yield* Ref.make(secondsAhead)
    // Every change to the clock, in order: a check reads the pending block, then sets the time, with nothing between.
    const changes = yield* Semaphore.make(1)
    const align = Effect.flatMap(Ref.get(ahead), (seconds) => alignClock(anvil, seconds))

    yield* Semaphore.withPermit(changes, Effect.ignore(align)).pipe(
      Effect.repeat(Schedule.spaced(CLOCK_INTERVAL)),
      Effect.provideService(Clock.Clock, wallClock),
      Effect.forkScoped
    )

    return {
      moveAhead: (seconds) => Semaphore.withPermit(changes, Effect.andThen(Ref.set(ahead, seconds), align))
    }
  })
