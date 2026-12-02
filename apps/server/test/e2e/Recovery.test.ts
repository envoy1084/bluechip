import type { Call } from "@bluechip/chain/account/Owners"
import { requestedAt } from "@bluechip/chain/account/Recovery"
import { Conflict } from "@bluechip/domain/Errors"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schedule from "effect/Schedule"
import { Accounts } from "../../src/modules/accounts/Accounts.ts"
import { AuditLog } from "../../src/modules/audit/AuditLog.ts"
import { RecoveryStore } from "../../src/modules/recovery/RecoveryStore.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { origin } from "../utils/TestConfig.ts"
import { testPasskey } from "../utils/TestPasskey.ts"
import { TestRecovery } from "../utils/TestRecovery.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(
  Layer.merge(TestRecovery.layer, TestUsers.layer).pipe(Layer.provideMerge(TestServer("cluster_e2e_recovery"))),
  {
    excludeTestServices: true, // Owner and recovery operations land on the devnet on the real clock.
    timeout: "60 seconds"
  }
)("account recovery", (it) => {
  describe("POST /api/account/recovery/key, then /key-changes/:id/confirm", () => {
    it.effect("a recovery passkey set up with Face ID: locked on chain and active, told and audited once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        yield* (yield* TestRecovery).setUp(user)
        const recovery = yield* user.client.accountRecovery.get()
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["RecoveryKeyAdded"], limit: 10 })
        const audited = yield* (yield* AuditLog).chain(user.id)

        assert.deepStrictEqual([recovery.key?.status, recovery.request], ["active", null])
        assert.deepStrictEqual(
          told.map(({ event }) => event._tag === "RecoveryKeyAdded" && event.recoveryKeyId),
          [recovery.key!.id]
        )
        assert.deepStrictEqual(
          audited.filter((entry) => entry.action === "recoveryKey.add").map((entry) => entry.target),
          [{ type: "recoveryKey", id: recovery.key!.id }]
        )
      }))

    it.effect("its lock settled again by another process, from the row as it read it: nothing moves", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* TestRecovery).setUp(user)
        const store = yield* RecoveryStore
        const { key } = Option.getOrThrow(yield* store.keyOf(user.id))
        const asRead = { ...key, status: "locking" as const, userOpHash: "0x01", lockedAt: null }

        const moved = yield* store.moveKey(yield* Database, asRead, { status: "active", userOpHash: null })
        const audited = yield* (yield* AuditLog).chain(user.id)

        assert.strictEqual(Option.isNone(moved), true)
        assert.strictEqual(audited.filter((entry) => entry.action === "recoveryKey.add").length, 1)
      }))
  })

  describe("POST /api/recovery/request, then /recovery/:id/confirm", () => {
    it.effect("a recovery asked for with the recovery passkey: on chain, waiting 48 hours from its block, told once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const recovery = yield* TestRecovery
        const recoveryKey = yield* recovery.setUp(user)

        const { recovering } = yield* recovery.request(recoveryKey)
        const request = recovering.request!
        const stored = yield* (yield* RecoveryStore).latest(user.id)
        const at = yield* requestedAt(user.account, Option.getOrThrow(stored).calls[0] as Call)
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["RecoveryRequested"], limit: 10 })
        const security = yield* user.client.audit.security({ query: {} })

        const dueAt = DateTime.add(DateTime.makeUnsafe(at! * 1000), { hours: 48 })
        assert.deepStrictEqual(
          [recovering.account, request.status, request.executableAt],
          [user.account, "waiting", dueAt]
        )
        assert.deepStrictEqual(
          told.map(({ event }) => event._tag === "RecoveryRequested" && [event.recoveryId, event.dueAt]),
          [[request.id, dueAt]]
        )
        assert.deepStrictEqual(
          security.items.filter((entry) => entry.action === "recovery.request").map((entry) => entry.target),
          [{ type: "recovery", id: request.id }]
        )
      }))

    it.effect("409: asked for after the recovery passkey was removed", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const recovery = yield* TestRecovery
        const recoveryKey = yield* recovery.setUp(user)
        const recovering = yield* recovery.signIn(recoveryKey)
        const removal = yield* user.client.accountRecovery.removeKey({
          payload: { requestId: crypto.randomUUID() as never }
        })
        yield* user.client.accountRecovery.confirmKey({
          params: { id: removal.id },
          payload: { credential: user.passkey.assert(removal.options["challenge"] as string) }
        })
        yield* user.client.accountRecovery.get().pipe(
          Effect.repeat({
            until: (current) => current.key === null,
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        const ceremony = yield* recovering.recovering.passkeyOptions()

        const refused = yield* recovering.recovering.request({
          payload: {
            challengeId: ceremony.challengeId,
            credential: testPasskey(origin, "localhost").register(ceremony.options["challenge"] as string)
          }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Conflict({ reason: "noRecoveryKey" }))
      }))
  })

  describe("POST /api/account/recovery/cancel", () => {
    it.effect("a waiting recovery cancelled from the app: the guard's cancel lands, the new passkey removed", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const recovery = yield* TestRecovery
        const recoveryKey = yield* recovery.setUp(user)
        const { newPasskey, recovering } = yield* recovery.request(recoveryKey)

        const cancelled = yield* user.client.accountRecovery.cancel()
        const passkey = yield* (yield* Accounts).findPasskey(newPasskey.credentialId)
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["RecoveryCancelled"], limit: 10 })

        assert.deepStrictEqual(
          [cancelled.request?.id, cancelled.request?.status, cancelled.request?.cancelledFrom],
          [recovering.request!.id, "cancelled", "app"]
        )
        assert.deepStrictEqual(Option.map(passkey, (row) => row.status), Option.some("removed"))
        assert.deepStrictEqual(
          told.map(({ event }) => event._tag === "RecoveryCancelled" && [event.recoveryId, event.via]),
          [[recovering.request!.id, "app"]]
        )
      }))

    it.effect("409: nothing waiting to cancel", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.accountRecovery.cancel().pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Conflict({ reason: "noRecoveryRequest" }))
      }))
  })
})
