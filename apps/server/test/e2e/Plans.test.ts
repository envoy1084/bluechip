import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

const reason = "Raised for a beta tester"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_plans"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("plans", (it) => {
  describe("GET /api/plan", () => {
    it.effect("a new user: free, nothing used", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const plan = yield* user.client.plans.mine()

        assert.deepStrictEqual(
          [plan.plan, plan.version, plan.entitlements["agents.max"], plan.overrides.length],
          ["free", 1, 2, 0]
        )
        assert.deepStrictEqual(
          plan.meters.find((meter) => meter.meter === "gas.sponsoredUsd")!.used,
          0
        )
      }))
  })

  describe("POST /api/admin/users/:id/overrides", () => {
    it.effect("an admin raises a user's agents: the user's plan says so at once", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* user.client.plans.mine()

        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: { requestId: crypto.randomUUID() as never, key: "agents.max", value: 10, until: null, reason }
        })
        const plan = yield* user.client.plans.mine()

        assert.deepStrictEqual([plan.entitlements["agents.max"], plan.overrides.map((override) => override.reason)], [
          10,
          [reason]
        ])
      }))

    it.effect("an admin gives a user Pro for a week: Pro at once, until then", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        const until = DateTime.add(DateTime.startOf(yield* DateTime.now, "day"), { days: 7 })

        const assigned = yield* admin.client.admin.assignPlan({
          params: { id: user.id },
          payload: { requestId: crypto.randomUUID() as never, plan: "pro", reason, until }
        })
        const plan = yield* user.client.plans.mine()

        assert.deepStrictEqual([assigned.plan, assigned.until, plan.plan, plan.entitlements["trading.feeBps"]], [
          "pro",
          until,
          "pro",
          5
        ])
      }))

    it.effect("support: forbidden, support may only look", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const support = yield* users.admin("support")

        const refused = yield* support.client.admin.setOverride({
          params: { id: user.id },
          payload: { requestId: crypto.randomUUID() as never, key: "agents.max", value: 10, until: null, reason }
        }).pipe(Effect.flip)

        assert.strictEqual(refused._tag, "Forbidden")
      }))

    it.effect("a user's own session: unauthenticated on admin routes", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.admin.switches().pipe(Effect.flip)

        assert.strictEqual(refused._tag, "Unauthenticated")
      }))

    it.effect("the change is in the user's audit log, as the admin, with the reason", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")

        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: { requestId: crypto.randomUUID() as never, key: "exports.perMonth", value: 50, until: null, reason }
        })
        const trail = yield* admin.client.admin.audit({
          params: { id: user.id },
          query: { reason: "Checking the change" }
        })

        assert.deepStrictEqual(
          trail.items.filter((entry) => entry.action === "override.set").map((entry) => [entry.actor, entry.reason]),
          [["admin", reason]]
        )
      }))
  })

  describe("POST /api/exports", () => {
    it.effect("refused twice past the month's exports: told once that day", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (let n = 0; n < 4; n++) {
          yield* user.client.exports.create({
            payload: { requestId: crypto.randomUUID() as never, kind: "audit", format: "json", taxYear: null }
          }).pipe(Effect.ignore)
        }

        const notified = yield* user.client.notifications.list({ query: {} }).pipe(
          Effect.repeat({
            until: (page) => page.items.some((item) => item.kind === "limitReached"),
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        assert.deepStrictEqual(
          notified.items.filter((item) => item.kind === "limitReached").map((item) => item.title),
          ["You've reached your exports"]
        )
      }))

    it.effect("the third export of a month on free: the limit reached", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        for (let n = 0; n < 2; n++) {
          yield* user.client.exports.create({
            payload: { requestId: crypto.randomUUID() as never, kind: "audit", format: "json", taxYear: null }
          })
        }

        const refused = yield* user.client.exports.create({
          payload: { requestId: crypto.randomUUID() as never, kind: "audit", format: "json", taxYear: null }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused._tag === "LimitReached" && [refused.key, refused.limit, refused.used], [
          "exports.perMonth",
          2,
          2
        ])
      }))
  })
})
