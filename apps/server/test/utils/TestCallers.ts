// `Callers` for the middlewares tested on their own, without the auth module: a session cookie is live when its token
// starts with `live-`, and every other is made up.
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Callers, LiveSessions } from "../../src/platform/http/Caller.ts"

export const TestCallers = Callers.layer.pipe(
  Layer.provide(
    Layer.succeed(LiveSessions, LiveSessions.of({ isLive: (token) => Effect.succeed(token.startsWith("live-")) }))
  )
)
