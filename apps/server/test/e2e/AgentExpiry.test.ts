import { ChainClient } from "@bluechip/chain/ChainClient"
import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import { DEFAULT_SETTINGS } from "@bluechip/domain/automations/Settings"
import { Address, type AgentId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Grant from "@namera-ai/sdk/Grant"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { AgentRequests } from "../../src/modules/agents/AgentRequests.ts"
import { Agents } from "../../src/modules/agents/Agents.ts"
import { AgentSessions } from "../../src/modules/agents/AgentSessions.ts"
import { AgentStore } from "../../src/modules/agents/AgentStore.ts"
import { Automations } from "../../src/modules/automations/Automations.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestClocks } from "../utils/TestClocks.ts"
import { TestServerIsolated } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// A devnet of the file's own: its clocks move 91 days ahead, which the worker's shared chain must never do.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServerIsolated("cluster_e2e_agent_expiry"))), {
  excludeTestServices: true, // The bundler, the chain and the server's clock run on the real clock, moved ahead.
  timeout: "120 seconds"
})("an agent's session ending", (it) => {
  describe("Agents.expire", () => {
    it.effect("91 days after its lock: expired, told once, and its automation paused", () =>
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
            times: 40
          })
        )
        const automation = yield* user.client.automations.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            draft: new AutomationDraft({
              name: "Morning note",
              agentId: lock.agent.id,
              trigger: { type: "schedule", config: { days: [], time: "09:00" as never, timeZone: "UTC" as never } },
              conditions: [],
              action: { type: "notify", config: { message: "Good morning." } },
              settings: DEFAULT_SETTINGS
            } as never)
          }
        })

        yield* (yield* TestClocks).moveAhead(91 * 24 * 60 * 60)
        yield* (yield* Agents).expire({ userId: user.id })
        // The user's own sessions ended too, 30 days in: the records are read as bluechip holds them.
        const agent = yield* (yield* AgentStore).get(lock.agent.id as `agent_${string}`)
        const saved = yield* (yield* Automations).get(automation.id)
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["AgentExpired"], limit: 10 })

        assert.deepStrictEqual([agent?.status, saved?.status], ["expired", "paused"])
        assert.deepStrictEqual(told.map(({ event }) => event._tag === "AgentExpired" && event.agentId), [
          lock.agent.id
        ])
      }))

    it.effect("an expired agent renewed: the same session's window moved 90 days on Base, its key and permission kept", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const owner = { id: user.id, account: Address.make(user.account) }
        const lock = yield* user.client.agents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            name: "Renewer" as never,
            template: null,
            spec: nvdaAgent
          }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        const store = yield* AgentStore
        const settled = store.get(lock.agent.id as `agent_${string}`).pipe(
          Effect.repeat({
            until: (agent) => agent?.status === "active" && agent.pendingSessionId === null,
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )
        const locked = yield* settled
        yield* (yield* TestClocks).moveAhead(91 * 24 * 60 * 60)
        yield* (yield* Agents).expire({ userId: user.id })

        const requests = yield* AgentRequests
        const renewal = yield* requests.renew(owner, lock.agent.id as AgentId, crypto.randomUUID())
        yield* requests.confirm(owner, renewal.id, user.passkey.assert(renewal.options["challenge"] as string))
        const renewed = yield* settled
        const sessions = yield* AgentSessions
        const [before, after] = yield* Effect.forEach(
          [locked!.currentSessionId, renewed!.currentSessionId],
          (id) => sessions.get(id)
        )
        const onchain = yield* (yield* ChainClient).use(
          "sessions",
          (client) => Grant.list(client as never, { account: user.account })
        )

        assert.deepStrictEqual([after!.sessionKey, after!.permissionId], [before!.sessionKey, before!.permissionId])
        assert.deepStrictEqual(
          onchain.map((session) => [session.id, session.validUntil]),
          [[before!.permissionId, Math.floor(DateTime.toEpochMillis(after!.validUntil!) / 1000)]]
        )
      }))
  })
})
