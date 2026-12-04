import { guardSession } from "@bluechip/chain/account/Recovery"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { lockCalls } from "@bluechip/chain/policies/Session"
import { Devnet } from "@bluechip/devnet/Devnet"
import { Conflict } from "@bluechip/domain/Errors"
import { assert, describe, layer } from "@effect/vitest"
import * as Session from "@namera-ai/sdk/Session"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ForeignSessions } from "../../src/modules/agents/ForeignSessions.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestRecovery } from "../utils/TestRecovery.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(
  Layer.merge(TestRecovery.layer, TestUsers.layer).pipe(Layer.provideMerge(TestServer("cluster_e2e_foreign_sessions"))),
  {
    excludeTestServices: true, // The bundler and the chain run on the real clock.
    timeout: "90 seconds"
  }
)("sessions bluechip didn't make", (it) => {
  describe("ForeignSessions.check, then POST /api/agents/remove-all", () => {
    it.effect("a session enabled outside bluechip: found once beside an agent's, then removed with the agents", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Ender" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active",
            schedule: Schedule.spaced("250 millis"),
            times: 60
          })
        )

        // Another app enables a session on the account, as the account itself.
        const outsider = guardSession({
          deployment: yield* ChainDeployment,
          signer: privateKeyToAddress(generatePrivateKey()),
          id: "outsider"
        })
        const { anvil } = yield* Devnet
        const account = user.account as `0x${string}`
        yield* anvil.setBalance(account, 10n ** 18n)
        yield* anvil.impersonating(
          account,
          Effect.forEach(lockCalls(outsider), (call) => anvil.send("enable a session", { from: account, ...call }))
        )

        const foreign = yield* ForeignSessions
        const first = yield* foreign.check({ userId: user.id })
        const again = yield* foreign.check({ userId: user.id })
        const listed = yield* user.client.agents.foreignSessions()
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["ForeignSessionFound"], limit: 10 })

        assert.deepStrictEqual(
          [first.found, again.found, listed.map((session) => session.permissionId), told.length],
          [1, 0, [Session.getPermissionId(outsider).toLowerCase()], 1]
        )

        const removal = yield* user.client.agents.removeAll({ payload: { requestId: crypto.randomUUID() as never } })
        yield* user.client.agents.confirmRemoveAll({
          params: { id: removal.id },
          payload: { credential: user.passkey.assert(removal.options["challenge"] as string) }
        })
        const left = yield* user.client.agents.foreignSessions().pipe(
          Effect.repeat({
            until: (sessions) => sessions.length === 0,
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )

        assert.deepStrictEqual([removal.agents.length, removal.foreign.length, left], [1, 1, []])
      }))

    it.effect("an account with only bluechip's own sessions (an agent's, the recovery key's and the guard's): none found", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Ender" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active",
            schedule: Schedule.spaced("250 millis"),
            times: 60
          })
        )

        yield* (yield* TestRecovery).setUp(user)

        const checked = yield* (yield* ForeignSessions).check({ userId: user.id })

        assert.deepStrictEqual([checked.found, yield* user.client.agents.foreignSessions()], [0, []])
      }))

    it.effect("409: nothing to remove, no agents and no sessions bluechip didn't make", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.agents.removeAll({ payload: { requestId: crypto.randomUUID() as never } })
          .pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Conflict({ reason: "nothingToRemove" }))
      }))
  })
})
