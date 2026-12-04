import { Forbidden, NotFound } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { NameRefused } from "@bluechip/domain/names/Name"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Names live in memory here (no Namespace key), one registry for the file: each test claims handles of its own.

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_names"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("names", (it) => {
  describe("GET /api/names/check", () => {
    it.effect("a free handle, typed in capitals: available, as ENSIP-15 normalises it", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `free${crypto.randomUUID().slice(0, 8)}`

        const checked = yield* user.client.names.check({ query: { handle: handle.toUpperCase() } })

        assert.deepStrictEqual([checked.handle, checked.status], [handle, "available"])
      }))

    it.effect("a reserved handle: reserved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const checked = yield* user.client.names.check({ query: { handle: "coinbase-support" } })

        assert.strictEqual(checked.status, "reserved")
      }))
  })

  describe("POST /api/names/claim", () => {
    it.effect("a first name: claimed, GET /api/names/me says so, and told once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `first${crypto.randomUUID().slice(0, 8)}`

        const claimed = yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle }
        })
        const mine = yield* user.client.names.mine()
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["NameClaimed"], limit: 10 })

        assert.deepStrictEqual([claimed.name, claimed.nextChangeAt === null], [`${handle}.bchip.eth`, false])
        assert.deepStrictEqual(mine?.name, `${handle}.bchip.eth`)
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "NameClaimed" && event.name), [
          `${handle}.bchip.eth`
        ])
      }))

    it.effect("the same handle claimed again by its owner: the same name, told once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const handle = `again${crypto.randomUUID().slice(0, 8)}`

        yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const again = yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle }
        })
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["NameClaimed"], limit: 10 })

        assert.deepStrictEqual([again.name, told.length], [`${handle}.bchip.eth`, 1])
      }))

    it.effect("409: a handle someone else has", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [first, second] = [yield* users.make, yield* users.make]
        const handle = `taken${crypto.randomUUID().slice(0, 8)}`
        yield* first.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })

        const refused = yield* second.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle }
        })
          .pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NameRefused({ reason: "taken", nextChangeAt: null }))
      }))

    it.effect("two people claiming one handle at once: one has it, the other is refused", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [first, second] = [yield* users.make, yield* users.make]
        const handle = `race${crypto.randomUUID().slice(0, 8)}`

        const outcomes = yield* Effect.all(
          [first, second].map((user) =>
            user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } }).pipe(
              Effect.result
            )
          ),
          { concurrency: "unbounded" }
        )

        assert.deepStrictEqual(outcomes.map((outcome) => outcome._tag).sort(), ["Failure", "Success"])
      }))

    it.effect("409: a change within 30 days, with when it may change", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const claimed = yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: `soon${crypto.randomUUID().slice(0, 8)}` }
        })

        const refused = yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: `other${crypto.randomUUID().slice(0, 8)}` }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NameRefused({ reason: "tooSoon", nextChangeAt: claimed.nextChangeAt }))
      }))

    it.effect("409: a reserved handle, before Namespace is asked", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: "nvda" }
        })
          .pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NameRefused({ reason: "reserved", nextChangeAt: null }))
      }))
  })

  describe("POST /api/names/release", () => {
    it.effect("a name released: gone from GET /api/names/me, and free for anyone to claim", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [owner, other] = [yield* users.make, yield* users.make]
        const handle = `gone${crypto.randomUUID().slice(0, 8)}`
        yield* owner.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })

        yield* owner.client.names.release({ payload: { requestId: RequestId.make(crypto.randomUUID()) } })
        const mine = yield* owner.client.names.mine()
        const checked = yield* other.client.names.check({ query: { handle } })
        const reclaimed = yield* other.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle }
        })

        assert.deepStrictEqual([mine, checked.status], [null, "available"])
        assert.strictEqual(reclaimed.name, `${handle}.bchip.eth`)
      }))

    it.effect("404: no name to release", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.names.release({
          payload: { requestId: RequestId.make(crypto.randomUUID()) }
        })
          .pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NotFound({ resource: "name", id: user.id }))
      }))
  })

  describe("the primary name on Base", () => {
    it.effect("GET /api/names/primary on the local chain, which has no registrar: notOffered", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const primary = yield* user.client.names.primary()

        assert.deepStrictEqual(primary, { status: "notOffered" })
      }))

    it.effect("403: preparing it where it isn't offered", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* user.client.names.claim({
          payload: { requestId: RequestId.make(crypto.randomUUID()), handle: `base${crypto.randomUUID().slice(0, 8)}` }
        })

        const refused = yield* user.client.names.preparePrimary({
          payload: { requestId: RequestId.make(crypto.randomUUID()) }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Forbidden())
      }))
  })
})
