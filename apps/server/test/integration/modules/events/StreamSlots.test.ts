import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { MAX_STREAMS, StreamSlots } from "../../../../src/modules/events/StreamSlots.ts"
import { newUser } from "../../../fixtures/Events.ts"
import { TestValkey, ValkeyDown } from "../../../utils/TestStores.ts"

describe("StreamSlots.take", () => {
  layer(StreamSlots.layer.pipe(Layer.provide(TestValkey())))("with Valkey", (it) => {
    it.effect("the 10th stream opens", () =>
      Effect.gen(function*() {
        const slots = yield* StreamSlots
        const user = newUser()
        for (let stream = 1; stream < MAX_STREAMS; stream++) yield* slots.take(user)

        yield* slots.take(user)
      }))

    it.effect("the 11th is refused", () =>
      Effect.gen(function*() {
        const slots = yield* StreamSlots
        const user = newUser()
        for (let stream = 1; stream <= MAX_STREAMS; stream++) yield* slots.take(user)

        const refused = yield* Effect.flip(slots.take(user))

        assert.deepStrictEqual([refused._tag, refused.limit], ["TooManyStreams", 10])
      }))

    it.effect("a stream closed gives its slot back", () =>
      Effect.gen(function*() {
        const slots = yield* StreamSlots
        const user = newUser()
        const taken = yield* Effect.forEach(Array.from({ length: MAX_STREAMS }), () => slots.take(user))

        yield* taken[0]!.release
        yield* slots.take(user)
      }))
  })

  layer(Layer.fresh(StreamSlots.layer).pipe(Layer.provide(ValkeyDown)))("with Valkey down", (it) => {
    it.effect("a stream opens uncounted", () =>
      Effect.gen(function*() {
        yield* (yield* StreamSlots).take(newUser())
      }))
  })
})
