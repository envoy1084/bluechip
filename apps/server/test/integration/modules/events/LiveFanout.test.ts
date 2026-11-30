import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { liveConsumer } from "../../../../src/modules/events/LiveFanout.ts"
import { EventConsumers } from "../../../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../../../src/platform/live/LiveEvents.ts"
import { deposit, newUser, ownedBy, settled } from "../../../fixtures/Events.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(LiveEvents.layerMemory.pipe(Layer.provideMerge(TestEventLog)))("liveConsumer", (it) => {
  it.effect("tells the user's streams which areas their events changed, with each event's id", () =>
    Effect.gen(function*() {
      const log = yield* EventLog
      const user = newUser()
      const stream = yield* (yield* LiveEvents).subscribe(user)
      const trade = yield* log.write(settled(), ownedBy(user))
      const cash = yield* log.write(deposit(100n), ownedBy(user))

      yield* (yield* EventConsumers).drain(liveConsumer)

      const told = yield* stream.pipe(Stream.take(2), Stream.runCollect)
      assert.deepStrictEqual(told, [
        { _tag: "Changed", eventId: trade.id, areas: ["portfolio", "intents"] },
        { _tag: "Changed", eventId: cash.id, areas: ["portfolio"] }
      ])
    }).pipe(Effect.scoped))
})
