import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { Challenges } from "../../../../src/modules/auth/Challenges.ts"
import { TestDatabase } from "../../../utils/TestStores.ts"

// On the test clock, at 1970: no other test's challenge is that old, so the sweep only ever finds this file's.
layer(Challenges.layer.pipe(Layer.provide(TestDatabase)))("Challenges", (it) => {
  describe("sweep", () => {
    it.effect("a challenge past its five minutes: deleted, so it can never be used", () =>
      Effect.gen(function*() {
        const challenges = yield* Challenges
        const id = yield* challenges.issue("login", "challenge-old")
        yield* TestClock.adjust("6 minutes")

        const deleted = yield* challenges.sweep
        yield* TestClock.setTime(0)
        const used = yield* Effect.flip(challenges.consume("login", id))

        assert.deepStrictEqual([deleted >= 1, used._tag], [true, "SignatureRejected"])
      }))

    it.effect("a challenge within its five minutes: kept, and used once", () =>
      Effect.gen(function*() {
        const challenges = yield* Challenges
        const id = yield* challenges.issue("login", "challenge-fresh")
        yield* TestClock.adjust("4 minutes")

        yield* challenges.sweep

        assert.strictEqual(yield* challenges.consume("login", id), "challenge-fresh")
      }))
  })
})
