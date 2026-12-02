import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AgentStore } from "../../src/modules/agents/AgentStore.ts"
import { Entitlements } from "../../src/modules/plans/Entitlements.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_agent_installs"))), {
  excludeTestServices: true, // Owner operations land on the devnet on the real clock.
  timeout: "60 seconds"
})("an agent's installs", (it) => {
  describe("POST /api/agents", () => {
    it.effect("the month's installs used up: refused, and no draft left behind", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "sessions.installsPerMonth",
            value: 0,
            until: null,
            reason: "No installs for this test"
          }
        })

        const refused = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Refused" as never,
            template: null,
            spec: nvdaAgent
          }
        }).pipe(Effect.flip)
        const agents = yield* user.client.agents.list()

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit], [
          "sessions.installsPerMonth",
          0
        ])
        assert.deepStrictEqual(agents, [])
      }))

    it.effect("a lock prepared, then signed: counted once it is sent, not before", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const entitlements = yield* Entitlements
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Counted" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        const prepared = yield* entitlements.used(user.id, "sessions.installs")

        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        const signed = yield* entitlements.used(user.id, "sessions.installs")

        assert.deepStrictEqual([prepared, signed], [0, 1])
      }))
  })

  describe("AgentStore.save", () => {
    it.effect("if unchanged, on an agent another change moved on: nothing written, nothing told", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const store = yield* AgentStore
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Moved" as never, template: null, spec: nvdaAgent }
        })
        const stale = (yield* store.get(lock.agent.id as never))!
        yield* user.client.agents.remove({
          params: { id: lock.agent.id },
          payload: { requestId: crypto.randomUUID() as never }
        })

        const events = yield* EventLog
        const before = yield* events.read({ userId: user.id, limit: 100 })

        const saved = yield* store.save(stale, { status: "locking" }, { ifUnchanged: true })
        const after = yield* events.read({ userId: user.id, limit: 100 })

        assert.strictEqual(saved.status, "removed")
        assert.strictEqual(after.length, before.length)
      }))
  })
})
