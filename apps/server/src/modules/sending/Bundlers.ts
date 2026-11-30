// The bundler's health, as the sender reads it before each operation: it answers `eth_supportedEntryPoints` within
// two seconds, checked at most every ten. While it doesn't, new trades wait as `unavailable` and safety operations
// keep retrying.
import * as Cache from "effect/Cache"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Namera } from "../../platform/namera/Namera.ts"

/** The bundler's health. */
export class Bundlers extends Context.Service<Bundlers, {
  readonly healthy: Effect.Effect<boolean>
}>()("@bluechip/server/Bundlers") {
  static readonly layer = Layer.effect(
    Bundlers,
    Effect.gen(function*() {
      const namera = yield* Namera
      const checks = yield* Cache.make({
        capacity: 1,
        timeToLive: "10 seconds",
        lookup: (_: "bundler") =>
          Effect.tryPromise(() => namera.bundler.request({ method: "eth_supportedEntryPoints" })).pipe(
            Effect.timeout("2 seconds"),
            Effect.as(true),
            Effect.orElseSucceed(() => false)
          )
      })
      return Bundlers.of({ healthy: Cache.get(checks, "bundler") })
    })
  )
}
