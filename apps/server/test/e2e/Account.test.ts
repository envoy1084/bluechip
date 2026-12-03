import type { PasskeyId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Accounts } from "../../src/modules/accounts/Accounts.ts"
import { Sessions } from "../../src/modules/auth/Sessions.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_account"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("account", (it) => {
  describe("signing up", () => {
    it.effect("a new account: created on the free plan and signed in, each told once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const told = yield* (yield* EventLog).read({ userId: user.id, limit: 10 })
        const plan = yield* user.client.plans.mine()
        const security = yield* user.client.audit.security({ query: {} })

        assert.deepStrictEqual(told.map(({ event }) => event._tag), ["AccountCreated", "PlanAssigned", "SignedIn"])
        assert.deepStrictEqual([plan.plan, plan.version], ["free", 1])
        assert.deepStrictEqual(security.items.map((entry) => entry.action), ["auth.signIn"])
      }))
  })

  describe("POST /api/account/devices/:id/sign-out", () => {
    it.effect("another device signed out: told once, and its session refused", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const sessions = yield* Sessions
        const [owner] = yield* (yield* Accounts).owners(user.id)
        const other = yield* sessions.create({
          userId: user.id,
          passkeyId: owner!.id as PasskeyId,
          device: "Safari on iPhone"
        })

        yield* user.client.account.signOutDevice({ params: { id: other.id } })
        const signedOut = yield* (yield* EventLog).read({ userId: user.id, types: ["SignedOut"], limit: 10 })
        const refused = yield* sessions.user(other.token)

        assert.deepStrictEqual(
          signedOut.map(({ event }) => event._tag === "SignedOut" && event.sessionId),
          [other.id]
        )
        assert.deepStrictEqual(refused, Option.none())
      }))
  })

  describe("POST /api/account/dismiss-need", () => {
    it.effect("the recovery key's suggestion dismissed twice: kept once, and GET /api/account/me says so", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        yield* user.client.account.dismissNeed({ payload: { need: "recoveryKey" } })
        const again = yield* user.client.account.dismissNeed({ payload: { need: "recoveryKey" } })
        const me = yield* user.client.account.me()

        assert.deepStrictEqual([again.dismissedNeeds, me.user.dismissedNeeds], [["recoveryKey"], ["recoveryKey"]])
      }))
  })
})
