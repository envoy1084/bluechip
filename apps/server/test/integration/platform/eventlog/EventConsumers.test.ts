import type { EventId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import { type Consumer, EventConsumers } from "../../../../src/platform/eventlog/EventConsumers.ts"
import { EventContext } from "../../../../src/platform/eventlog/EventContext.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { deposit, newUser, ownedBy } from "../../../fixtures/Events.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// Another process's consumers: their own connections, on the same log.
const otherProcess = Layer.build(Layer.fresh(TestEventLog)).pipe(
  Effect.map((context) => Context.get(context, EventConsumers))
)

layer(TestEventLog)("EventConsumers", (it) => {
  // A consumer group of the test's own, recording the events of `users` it handles, in order.
  const recorder = (users: ReadonlyArray<string>, handled: Ref.Ref<ReadonlyArray<EventId>>): Consumer => ({
    group: `test-${crypto.randomUUID()}`,
    types: ["DepositReceived"],
    handle: (envelope) =>
      envelope.userId !== null && users.includes(envelope.userId)
        ? Ref.update(handled, (ids) => [...ids, envelope.id])
        : Effect.void
  })

  describe("drain", () => {
    it.effect("handles a user's events in the order they were written", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const user = newUser()
        const written = yield* Effect.forEach(
          [1n, 2n, 3n, 4n, 5n],
          (amount) => log.write(deposit(amount), ownedBy(user))
        )
        const handled = yield* Ref.make<ReadonlyArray<EventId>>([])

        yield* (yield* EventConsumers).drain(recorder([user], handled))

        assert.deepStrictEqual(yield* Ref.get(handled), written.map((event) => event.id))
      }))

    it.effect("a group drained again handles only what was written since", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const consumers = yield* EventConsumers
        const user = newUser()
        const handled = yield* Ref.make<ReadonlyArray<EventId>>([])
        const consumer = recorder([user], handled)
        yield* log.write(deposit(1n), ownedBy(user))
        yield* consumers.drain(consumer)
        const later = yield* log.write(deposit(2n), ownedBy(user))
        yield* Ref.set(handled, [])

        yield* (yield* otherProcess).drain(consumer)

        assert.deepStrictEqual(yield* Ref.get(handled), [later.id])
      }).pipe(Effect.scoped))

    it.effect("two processes draining one group at once handle each event once", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const users = Array.from({ length: 8 }, newUser)
        const written = yield* Effect.forEach(users, (user) => log.write(deposit(1n), ownedBy(user)))
        const handled = yield* Ref.make<ReadonlyArray<EventId>>([])
        const consumer = recorder(users, handled)

        yield* Effect.all([(yield* EventConsumers).drain(consumer), (yield* otherProcess).drain(consumer)], {
          concurrency: 2
        })

        assert.deepStrictEqual(
          [...(yield* Ref.get(handled))].sort(),
          written.map((event) => event.id).sort()
        )
      }).pipe(Effect.scoped))

    it.effect("an event whose handler fails is handled again on the next drain", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const consumers = yield* EventConsumers
        const user = newUser()
        const event = yield* log.write(deposit(1n), ownedBy(user))
        const attempts = yield* Ref.make(0)
        const handled = yield* Ref.make<ReadonlyArray<EventId>>([])
        const flaky: Consumer = {
          group: `test-${crypto.randomUUID()}`,
          types: ["DepositReceived"],
          handle: (envelope) =>
            envelope.userId !== user ? Effect.void : Effect.gen(function*() {
              if ((yield* Ref.updateAndGet(attempts, (n) => n + 1)) === 1) return yield* Effect.fail("not yet")
              yield* Ref.update(handled, (ids) => [...ids, envelope.id])
            })
        }

        yield* consumers.drain(flaky)
        yield* consumers.drain(flaky)

        assert.deepStrictEqual([yield* Ref.get(handled), yield* Ref.get(attempts)], [[event.id], 2])
      }))

    it.effect("what a handler writes is caused by the event it handled, in the same work", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const user = newUser()
        const cause = yield* log.write(deposit(1n), ownedBy(user)).pipe(
          Effect.provideService(EventContext, {
            requestId: "r",
            correlationId: "run-9",
            causationId: null,
            client: null
          })
        )
        const follower: Consumer = {
          group: `test-${crypto.randomUUID()}`,
          types: ["DepositReceived"],
          handle: (envelope, tx) =>
            envelope.id === cause.id ? Effect.asVoid(log.append(tx, deposit(2n), ownedBy(user))) : Effect.void
        }

        yield* (yield* EventConsumers).drain(follower)

        const [, effect] = yield* log.read({ userId: user, limit: 10 })
        assert.deepStrictEqual([effect?.causationId, effect?.correlationId], [cause.id, "run-9"])
      }))
  })
})
