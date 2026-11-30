import * as Cron from "effect/Cron"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { History } from "./History.ts"

/** Every night: the logs' months past their retention archived and dropped, old chats and expired exports forgotten. */
export const HistoryCron = measuredCron({
  name: "history.nightly",
  cron: Cron.parseUnsafe("30 3 * * *"),
  execute: Effect.gen(function*() {
    const history = yield* History
    const now = yield* DateTime.now

    const dropped = yield* history.archive(now)
    const chats = yield* history.forgetChats(now)
    const files = yield* history.forgetExports(now)
    yield* Effect.logInfo("History kept to its retention").pipe(
      Effect.annotateLogs({ months: dropped.length, chats, exports: files })
    )
  }).pipe(Effect.withSpan("HistoryCron")),
  skipIfOlderThan: Duration.hours(6)
})
