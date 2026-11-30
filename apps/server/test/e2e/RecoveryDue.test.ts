import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { Accounts } from "../../src/modules/accounts/Accounts.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestClocks } from "../utils/TestClocks.ts"
import { TestRecovery } from "../utils/TestRecovery.ts"
import { TestServerIsolated } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// A devnet of the file's own: its clocks move 48 hours ahead, which the worker's shared chain must never do.
layer(
  Layer.merge(TestRecovery.layer, TestUsers.layer).pipe(
    Layer.provideMerge(TestServerIsolated("cluster_e2e_recovery_due"))
  ),
  {
    excludeTestServices: true, // The bundler, the chain and the server's clock run on the real clock, moved ahead.
    timeout: "120 seconds"
  }
)("a due recovery", (it) => {
  describe("POST /api/recovery/execute, then /recovery/:id/confirm", () => {
    it.effect("48 hours after it was asked for: the new passkey owns the account, every other device signed out", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const recovery = yield* TestRecovery
        const recoveryKey = yield* recovery.setUp(user)
        const { newPasskey, recovering } = yield* recovery.request(recoveryKey)

        yield* (yield* TestClocks).moveAhead(48 * 60 * 60 + 60)
        // The recovery sign-in lasts 15 minutes: the device signs in with its recovery passkey again.
        const client = yield* recovery.signIn(recoveryKey)
        const signing = yield* client.recovering.execute()
        yield* client.recovering.confirm({
          params: { id: signing.id },
          payload: { credential: recoveryKey.assert(signing.options["challenge"] as string) }
        })
        const done = yield* client.recovering.get().pipe(
          Effect.repeat({
            until: (current) => current.request?.status === "completed" || current.request?.status === "failed",
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        const me = yield* client.recovering.signInRecovered()
        const owners = yield* (yield* Accounts).owners(user.id)
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["RecoveryCompleted"], limit: 10 })
        const oldDevice = yield* user.client.account.devices().pipe(Effect.flip)

        assert.deepStrictEqual([done.request?.id, done.request?.status], [recovering.request?.id, "completed"])
        assert.deepStrictEqual(me.account.address as string, user.account)
        assert.deepStrictEqual(owners.map((owner) => owner.credentialId), [newPasskey.credentialId])
        assert.deepStrictEqual(
          told.map(({ event }) => event._tag === "RecoveryCompleted" && event.recoveryId),
          [recovering.request!.id]
        )
        assert.deepStrictEqual(oldDevice._tag, "Unauthenticated")
      }))
  })
})
