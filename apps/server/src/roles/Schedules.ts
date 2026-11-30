// Schedules and watchers that sweep everyone's rows, off when `SCHEDULES_ENABLED` is `false`: test servers on every
// worker share one database, each on its own chain, so a sweep from one would act on another's users. Tests run each
// sweep for their own user instead (`runDue(now, { userId })`, `check({ userId })`).
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/** `layer`, unless `SCHEDULES_ENABLED` is `false`. */
export const whenScheduled = <E, R>(layer: Layer.Layer<never, E, R>): Layer.Layer<never, E | Config.ConfigError, R> =>
  Layer.unwrap(Effect.gen(function*() {
    const enabled = yield* Config.Boolean("SCHEDULES_ENABLED").pipe(Config.withDefault(true))
    return enabled ? layer : Layer.empty
  }))
