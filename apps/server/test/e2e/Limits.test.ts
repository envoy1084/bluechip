import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_limits"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("limits", (it) => {
  describe("POST /api/agents", () => {
    it.effect("a fourth agent on free: the limit reached, with how many are allowed", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (const name of ["First", "Second", "Third"]) {
          yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
        }

        const refused = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Fourth" as never, template: null, spec: nvdaAgent }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "agents.max",
          3,
          3
        ])
      }))

    it.effect("two of the last allowed agent at once: one made, one refused", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (const name of ["First", "Second"]) {
          yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
        }

        const both = yield* Effect.all(
          ["Third", "Also third"].map((name) =>
            user.client.agents.create({
              payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
            }).pipe(Effect.result)
          ),
          { concurrency: "unbounded" }
        )

        assert.deepStrictEqual(both.map((result) => result._tag).sort(), ["Failure", "Success"])
      }))
  })

  describe("POST /api/channels/:platform/link-code", () => {
    it.effect("a plan with Telegram switched off: refused, no code", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "channels.telegram",
            value: false,
            until: null,
            reason: "No chats for this account"
          }
        })

        const refused = yield* user.client.channels.linkCode({ params: { platform: "telegram" } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit], [
          "channels.telegram",
          0
        ])
      }))

    it.effect("on free: a code to send to the bot", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const code = yield* user.client.channels.linkCode({ params: { platform: "telegram" } })

        assert.match(code.code, /^[A-HJ-NP-Z2-9]{8}$/)
      }))
  })
})
