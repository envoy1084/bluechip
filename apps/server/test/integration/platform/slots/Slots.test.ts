import { assert, describe, layer } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import { type SlotKind, Slots } from "../../../../src/platform/slots/Slots.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

layer(Slots.layer.pipe(Layer.provide(TestValkey())), {
  excludeTestServices: true // A waiting holder looks for a slot every second, on the real clock.
})("Slots", (it) => {
  const two: SlotKind = { name: "test", max: 2, lasts: "1 minute" }
  const one: SlotKind = { name: "test", max: 1, lasts: "1 minute" }

  describe("within", () => {
    it.effect("a third holder of two slots: waits until one of the first two ends", () =>
      Effect.gen(function*() {
        const slots = yield* Slots
        const key = crypto.randomUUID()
        const started = yield* Ref.make(0)
        const gates = yield* Effect.forEach([1, 2, 3], () => Deferred.make<void>())
        const hold = (n: number) =>
          Ref.update(started, (count) => count + 1).pipe(Effect.andThen(Deferred.await(gates[n]!)))

        const fibers = yield* Effect.forEach([0, 1, 2], (n) => Effect.forkChild(slots.within(two, key, hold(n))))
        yield* Ref.get(started).pipe(
          Effect.repeat({ until: (count) => count >= 2, schedule: Schedule.spaced("50 millis") })
        )
        const whileFull = yield* Ref.get(started)
        yield* Deferred.succeed(gates[0]!, undefined)
        yield* Deferred.succeed(gates[1]!, undefined)
        yield* Ref.get(started).pipe(
          Effect.repeat({ until: (count) => count === 3, schedule: Schedule.spaced("50 millis") })
        )
        yield* Deferred.succeed(gates[2]!, undefined)
        yield* Fiber.joinAll(fibers)

        assert.strictEqual(whileFull, 2)
      }))
  })

  describe("tryWithin", () => {
    it.effect("the only slot held: gives up after its wait, with nothing run", () =>
      Effect.gen(function*() {
        const slots = yield* Slots
        const key = crypto.randomUUID()
        const gate = yield* Deferred.make<void>()
        const holding = yield* Deferred.make<void>()
        const holder = yield* Effect.forkChild(
          slots.within(one, key, Deferred.succeed(holding, undefined).pipe(Effect.andThen(Deferred.await(gate))))
        )
        yield* Deferred.await(holding)

        const second = yield* slots.tryWithin(one, key, Effect.succeed("ran"), "1 second")
        yield* Deferred.succeed(gate, undefined)
        yield* Fiber.join(holder)

        assert.deepStrictEqual(second, Option.none())
      }))

    it.effect("a free slot: runs at once", () =>
      Effect.gen(function*() {
        const slots = yield* Slots

        const ran = yield* slots.tryWithin(one, crypto.randomUUID(), Effect.succeed("ran"), "1 second")

        assert.deepStrictEqual(ran, Option.some("ran"))
      }))
  })
})
