import { networks } from "@bluechip/chain/Network"
import type { RequestId } from "@bluechip/domain/Ids"
import { DAILY_LIMIT } from "@bluechip/domain/paper/Faucet"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { network } from "../../../../src/lib/network.ts"
import { setTestMoney } from "../../../../src/preview/panel/actions/account.ts"
import { setForeignSessions } from "../../../../src/preview/panel/actions/agents.ts"
import { addExport, clearExports } from "../../../../src/preview/panel/actions/plan.ts"
import { PreviewApi } from "../../../fixtures/previewApi.ts"

// The states the god mode panel puts the mock API in, read back through the API's typed client. Actions apply to the
// world directly (a store's saved actions would replay in every store made after it); settings live in session storage,
// which every store in this process shares, so each test puts back the setting it changed.
layer(PreviewApi.layer("heavy"))("the mock API in the panel's states", (it) => {
  describe("agents", () => {
    it.effect("GET /agents/foreign-sessions: the two the panel adds, then removed with every agent", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.update((world) => setForeignSessions.def.apply(world, 2))
        const found = yield* client.agents.foreignSessions()
        const removal = yield* client.agents.removeAll({ payload: { requestId: crypto.randomUUID() as RequestId } })
        assert.deepStrictEqual(
          [found.length, removal.foreign.map((session) => session.permissionId)],
          [2, found.map((session) => session.permissionId)]
        )
      }))
  })

  describe("admin console", () => {
    it.effect("GET /admin/auth/me: signed out, refused as unauthenticated", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.setAdmin("signedOut")
        const refused = yield* Effect.flip(client.adminAuth.me()).pipe(
          Effect.ensuring(Effect.sync(() => store.setAdmin("admin")))
        )
        assert.strictEqual(refused._tag, "Unauthenticated")
      }))

    it.effect("POST /admin/switches/:name: support may only look", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.setAdmin("support")
        const [me, refused] = yield* Effect.all([
          client.adminAuth.me(),
          Effect.flip(client.admin.setSwitch({
            params: { name: "assistant" },
            payload: { requestId: crypto.randomUUID() as RequestId, on: false, stocks: [], reason: "Resting" }
          }))
        ]).pipe(Effect.ensuring(Effect.sync(() => store.setAdmin("admin"))))
        assert.deepStrictEqual([me.role, refused._tag], ["support", "Forbidden"])
      }))

    it.effect("POST /admin/auth/enroll/options: an invite refused, then accepted", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.setAdminPasskey("refused")
        const refused = yield* Effect.flip(client.adminAuth.enrollOptions({ payload: { code: "preview" } })).pipe(
          Effect.ensuring(Effect.sync(() => store.setAdminPasskey("accepted")))
        )
        const ceremony = yield* client.adminAuth.enrollOptions({ payload: { code: "preview" } })
        assert.strictEqual(refused._tag, "SignatureRejected")
        assert.match(ceremony.challengeId, /^preview-challenge-\d+$/)
      }))
  })

  describe("money and exports", () => {
    it.effect("GET and POST /faucet: today's test money used up, nothing more given", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.update((world) => setTestMoney.def.apply(world, true))
        const allowance = yield* client.faucet.allowance()
        const refused = yield* Effect.flip(client.faucet.claim({ payload: { amount: DAILY_LIMIT } }))
        assert.deepStrictEqual([allowance.remaining, refused._tag], [0n, "FaucetLimitReached"])
      }))

    it.effect("GET /exports: one of each state the panel adds, the expired one's link run out", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.update((world) => {
          clearExports.def.apply(world)
          addExport.def.apply(world, "failed")
          addExport.def.apply(world, "expired")
        })
        const listed = yield* client.exports.list()
        // The mock dates its records by the wall clock, not the test's.
        const now = Date.now()
        assert.deepStrictEqual(
          listed.map((each) => [each.status, each.expiresAt !== null && DateTime.toEpochMillis(each.expiresAt) < now]),
          [["ready", true], ["failed", false]]
        )
      }))
  })

  describe("system", () => {
    it.effect("GET /version: on another network than the app's when the panel says so", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        store.setServerNetwork("other")
        const version = yield* client.system.version().pipe(
          Effect.ensuring(Effect.sync(() => store.setServerNetwork("same")))
        )
        assert.deepStrictEqual([version.network !== network, networks.includes(version.network)], [true, true])
      }))
  })
})
