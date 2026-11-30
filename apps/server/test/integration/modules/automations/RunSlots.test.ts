import type { UserId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import { RunSlots } from "../../../../src/modules/automations/RunSlots.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

layer(RunSlots.layer.pipe(Layer.provide(TestValkey())), {
  excludeTestServices: true // A waiting run looks for a slot every second, on the real clock.
})("RunSlots", (it) => {
  describe("within", () => {
    it.effect("a user's third run at once: waits until one of the first two ends", () =>
      Effect.gen(function*() {
        const slots = yield* RunSlots
        const userId = `user_${crypto.randomUUID()}` as UserId
        const started = yield* Ref.make(0)
        const gates = yield* Effect.forEach([1, 2, 3], () => Deferred.make<void>())
        const run = (n: number) =>
          Ref.update(started, (count) => count + 1).pipe(Effect.andThen(Deferred.await(gates[n]!)))

        const fibers = yield* Effect.forEach([0, 1, 2], (n) => Effect.forkChild(slots.within(userId, run(n))))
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
})
