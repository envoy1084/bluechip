import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { ForeignSessions } from "./ForeignSessions.ts"

/**
 * Every account's sessions checked for ones bluechip didn't make, once a day (05:00 UTC); a run more than an
 * hour late is skipped.
 */
export const ForeignSessionsCron = measuredCron({
  name: "agents.foreign_sessions",
  cron: Cron.parseUnsafe("0 5 * * *"),
  execute: Effect.gen(function*() {
    yield* (yield* ForeignSessions).check()
  }).pipe(Effect.withSpan("ForeignSessionsCron")),
  skipIfOlderThan: Duration.hours(1)
})
