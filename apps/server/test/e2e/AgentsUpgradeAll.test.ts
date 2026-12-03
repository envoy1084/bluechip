import { agentKey } from "@bluechip/chain/policies/Session"
import { readSpent } from "@bluechip/chain/policies/Usage"
import { Devnet } from "@bluechip/devnet/Devnet"
import { Conflict } from "@bluechip/domain/Errors"
import type { IntentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestContracts } from "../utils/TestContracts.ts"
import { TestServerReleasing } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Each test releases the version it starts on: they share the file's deployment, so they run one after another.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServerReleasing("cluster_e2e_agents_upgrade_all"))), {
  excludeTestServices: true, // Owner operations and trades land on the devnet on the real clock.
  timeout: "120 seconds"
})("updating every agent at once", (it) => {
  describe("POST /api/agents/upgrade", () => {
    it.effect("two agents on v0, one that spent today: both moved with one signature, its day carried", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        yield* devnet.alignPools
        const user = yield* (yield* TestUsers).make
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const ids = []
        for (const name of ["First", "Second"]) {
          const lock = yield* user.client.agents.create({
            payload: { requestId: crypto.randomUUID() as never, name: name as never, template: null, spec: nvdaAgent }
          })
          yield* user.client.agents.confirm({
            params: { id: lock.id },
            payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
          })
          yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
            Effect.repeat({
              until: (agent) => agent.status === "active" && agent.pendingSpec === null,
              schedule: Schedule.spaced("250 millis")
            })
          )
          ids.push(lock.agent.id)
        }
        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: ids[0]!,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        yield* user.client.intents.intent({ params: { id: (created as { readonly id: IntentId }).id } }).pipe(
          Effect.repeat({
            until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* contracts.release("v1")

        const upgrade = yield* user.client.agents.upgradeAll({ payload: { requestId: crypto.randomUUID() as never } })
        yield* user.client.agents.confirmUpgradeAll({
          params: { id: upgrade.id },
          payload: { credential: user.passkey.assert(upgrade.options["challenge"] as string) }
        })
        const moved = yield* user.client.agents.list().pipe(
          Effect.repeat({
            until: (agents) => agents.every((agent) => agent.status === "active" && agent.pendingSpec === null),
            schedule: Schedule.spaced("250 millis")
          })
        )
        const now = Math.floor(Date.now() / 1000)
        const spent = yield* Effect.forEach(
          ids,
          (id) => readSpent({ agent: agentKey(id), account: user.account, contracts: contracts.sessions.v1, now })
        )

        assert.deepStrictEqual(upgrade.agents.map((agent) => agent.id), ids)
        assert.deepStrictEqual(moved.map((agent) => agent.upgrade), [null, null])
        assert.deepStrictEqual(spent, [20_000_000n, 0n])
      }))

    it.effect("the same request id twice: the same signing request", () =>
      Effect.gen(function*() {
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Once" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active" && agent.pendingSpec === null,
            schedule: Schedule.spaced("250 millis")
          })
        )
        yield* contracts.release("v1")
        const requestId = crypto.randomUUID() as never

        const first = yield* user.client.agents.upgradeAll({ payload: { requestId } })
        const second = yield* user.client.agents.upgradeAll({ payload: { requestId } })

        assert.strictEqual(second.id, first.id)
      }))

    it.effect("409: every agent already on the latest contracts", () =>
      Effect.gen(function*() {
        const contracts = yield* TestContracts
        yield* contracts.release("v0")
        const user = yield* (yield* TestUsers).make
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Current" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (agent) => agent.status === "active" && agent.pendingSpec === null,
            schedule: Schedule.spaced("250 millis")
          })
        )

        const refused = yield* user.client.agents.upgradeAll({ payload: { requestId: crypto.randomUUID() as never } })
          .pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Conflict({ reason: "agentsUpToDate" }))
      }))
  })
})
