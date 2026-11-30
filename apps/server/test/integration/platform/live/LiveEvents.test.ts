import { LiveEvent } from "@bluechip/domain/Events"
import { UserId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { typeid } from "typeid-js"
import { LiveEvents } from "../../../../src/platform/live/LiveEvents.ts"
import { TestDatabase, TestValkey } from "../../../utils/TestStores.ts"

// A process of its own: its own LiveEvents on its own Valkey connection.
const process = Layer.build(Layer.fresh(LiveEvents.layer).pipe(Layer.provide([TestValkey(), TestDatabase]))).pipe(
  Effect.map((context) => Context.get(context, LiveEvents))
)

describe("LiveEvents.layer", () => {
  it.effect("an event published in one process reaches a subscriber in another: everyone's, and its own user's only", () =>
    Effect.gen(function*() {
      const publisher = yield* process
      const listener = yield* process
      const user = UserId.make(typeid("user").toString())
      const other = UserId.make(typeid("user").toString())
      // A sequence no other test publishes, since every test process shares the channel.
      const heartbeat = LiveEvent.cases.Heartbeat.make({
        at: DateTime.makeUnsafe("2026-11-30T12:00:00Z"),
        sequence: Math.floor(Math.random() * 1_000_000_000)
      })
      const stream = yield* listener.subscribe(user)

      yield* publisher.publish(LiveEvent.cases.AccountChanged.make({}), other)
      yield* publisher.publish(heartbeat)
      yield* publisher.publish(LiveEvent.cases.PortfolioChanged.make({}), user)

      const received = yield* stream.pipe(
        Stream.filter((event) =>
          event._tag !== "PriceTick" && (event._tag !== "Heartbeat" || event.sequence === heartbeat.sequence)
        ),
        Stream.take(2),
        Stream.runCollect
      )
      assert.deepStrictEqual(received.map((event) => event._tag), ["Heartbeat", "PortfolioChanged"])
    }).pipe(Effect.scoped))
})
