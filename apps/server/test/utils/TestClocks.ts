// The clocks of a test server on a devnet of its own (`TestServer(prefix, { isolated: true })`): the chain, Alto and
// the server, moved ahead together, so what waits on time (a recovery's 48 hours, a session's end) happens in a test.
// Only an isolated devnet's clocks move: the worker's shared chain is every file's.
import { DevnetClock } from "@bluechip/devnet/Devnet"
import type { DevnetError } from "@bluechip/devnet/DevnetError"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/** Moves the chain, the bundler and the server ahead of the real clock. */
export class TestClocks extends Context.Service<TestClocks, {
  /** Sets every clock `seconds` ahead of the real one (not further ahead: the devnet's clocks move the same way). */
  readonly moveAhead: (seconds: number) => Effect.Effect<void, DevnetError>
}>()("@bluechip/server/test/TestClocks") {
  /**
   * The server's clock (Effect's `Clock`, which `DateTime.now` and the engine's timers read) running as far ahead as
   * `moveAhead` last set, with `TestClocks` over the devnet's `DevnetClock`.
   */
  static readonly layer = Layer.effectContext(Effect.gen(function*() {
    const real = yield* Clock.Clock
    const devnet = yield* DevnetClock
    let aheadMillis = 0

    const ahead: Clock.Clock = {
      currentTimeMillisUnsafe: () => real.currentTimeMillisUnsafe() + aheadMillis,
      currentTimeMillis: Effect.sync(() => real.currentTimeMillisUnsafe() + aheadMillis),
      currentTimeNanosUnsafe: () => real.currentTimeNanosUnsafe() + BigInt(aheadMillis) * BigInt(1_000_000),
      currentTimeNanos: Effect.sync(() => real.currentTimeNanosUnsafe() + BigInt(aheadMillis) * BigInt(1_000_000)),
      monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
      monotonicTimeNanos: real.monotonicTimeNanos,
      sleep: (duration) => real.sleep(duration)
    }

    const moveAhead = Effect.fnUntraced(function*(seconds: number) {
      yield* devnet.moveAhead(seconds)
      aheadMillis = seconds * 1000
    })

    return Context.make(TestClocks, TestClocks.of({ moveAhead })).pipe(Context.add(Clock.Clock, ahead))
  }))
}
