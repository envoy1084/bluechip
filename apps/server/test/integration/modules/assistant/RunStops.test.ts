import { ConversationId, UserId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { RunStops } from "../../../../src/modules/assistant/RunStops.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

// Another runner: its own `RunStops`, on its own connection to the same Valkey.
const otherRunner = Layer.fresh(RunStops.layer).pipe(Layer.provide(TestValkey()))

layer(RunStops.layer.pipe(Layer.provide(TestValkey())), {
  excludeTestServices: true // A stop crosses Valkey and a deletion polls it, on the real clock.
})("RunStops", (it) => {
  describe("stop", () => {
    it.effect("a run going on another runner, stopped by its user: that runner stops it", () =>
      Effect.gen(function*() {
        const here = yield* RunStops
        const there = Context.get(yield* Layer.build(otherRunner), RunStops)
        const userId = UserId.make(typeid("user").toString())
        const stopped = yield* Deferred.make<void>()
        const runId = crypto.randomUUID()
        yield* there.started({
          runId,
          userId,
          conversationId: ConversationId.make(typeid("conversation").toString()),
          stop: Deferred.succeed(stopped, undefined)
        })

        const found = yield* here.stop(userId, runId)
        yield* Deferred.await(stopped)

        assert.isTrue(found)
      }).pipe(Effect.scoped))

    it.effect("another user's run: not found, and it goes on", () =>
      Effect.gen(function*() {
        const here = yield* RunStops
        const there = Context.get(yield* Layer.build(otherRunner), RunStops)
        const runId = crypto.randomUUID()
        yield* there.started({
          runId,
          userId: UserId.make(typeid("user").toString()),
          conversationId: ConversationId.make(typeid("conversation").toString()),
          stop: Effect.die("stopped by someone else")
        })

        const found = yield* here.stop(UserId.make(typeid("user").toString()), runId)

        assert.isFalse(found)
      }).pipe(Effect.scoped))
  })

  describe("closing", () => {
    it.effect("a conversation with a run on another runner: removed only once that run has ended", () =>
      Effect.gen(function*() {
        const here = yield* RunStops
        const there = Context.get(yield* Layer.build(otherRunner), RunStops)
        const conversationId = ConversationId.make(typeid("conversation").toString())
        const runId = crypto.randomUUID()
        const stopped = yield* Deferred.make<void>()
        const removedAfter: Array<string> = []
        yield* there.started({
          runId,
          userId: UserId.make(typeid("user").toString()),
          conversationId,
          stop: Deferred.succeed(stopped, undefined)
        })

        const removing = yield* Effect.forkChild(
          here.closing(conversationId, Effect.sync(() => removedAfter.push("removed")))
        )
        yield* Deferred.await(stopped)
        const closingMeanwhile = yield* here.isClosing(conversationId)
        removedAfter.push("ended")
        yield* there.ended(runId)
        yield* Fiber.join(removing)

        assert.isTrue(closingMeanwhile)
        assert.deepStrictEqual(removedAfter, ["ended", "removed"])
        assert.isFalse(yield* here.isClosing(conversationId))
      }).pipe(Effect.scoped))
  })
})
