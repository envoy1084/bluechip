import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { agentKey, changeCalls } from "@bluechip/chain/policies/Session"
import { type Agent, AgentsUpgrade, MAX_AGENTS_UPGRADED, transition } from "@bluechip/domain/agents/Agent"
import { Conflict, type NotFound, type SignatureRejected, type Unavailable } from "@bluechip/domain/Errors"
import type { AgentId, SigningRequestId } from "@bluechip/domain/Ids"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import { Database } from "../../platform/db/Database.ts"
import { IntentStore } from "../intents/IntentStore.ts"
import { OwnerOperations } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { AgentRequests } from "./AgentRequests.ts"
import { AgentSessions, contractsOf, nextContracts } from "./AgentSessions.ts"
import { type AgentRow, AgentStore } from "./AgentStore.ts"

/**
 * Moving every agent whose session runs on earlier contracts to the current ones, with one signature: each agent's
 * change keeps its rules and key and swaps its guard, carrying what it spent today, and all of them go in one owner
 * operation (up to `MAX_AGENTS_UPGRADED`). It is bluechip's change, so it never counts against the month's installs.
 * Each agent then settles as any change does (`AgentRequests.follow`).
 */
export class AgentUpgrades extends Context.Service<AgentUpgrades, {
  readonly prepare: (owner: Owner, requestId: string) => Effect.Effect<AgentsUpgrade, NotFound | Conflict | Unavailable>
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<ReadonlyArray<Agent>, NotFound | Conflict | SignatureRejected | Unavailable>
}>()("@bluechip/server/AgentUpgrades") {
  static readonly layer = Layer.effect(
    AgentUpgrades,
    Effect.gen(function*() {
      const db = yield* Database
      const deployment = yield* ChainDeployment
      const store = yield* AgentStore
      const sessions = yield* AgentSessions
      const requests = yield* AgentRequests
      const intents = yield* IntentStore
      const operations = yield* OwnerOperations
      const signing = yield* SigningRequests

      const toUpgrade = Effect.fnUntraced(function*(request: SigningRequestRow, rows: ReadonlyArray<AgentRow>) {
        return new AgentsUpgrade({
          id: request.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(request),
          agents: yield* Effect.forEach(rows, store.toAgent),
          expiresAt: request.expiresAt
        })
      })

      const agentsOf = (owner: Owner, request: SigningRequestRow) =>
        Effect.forEach(request.payload["agentIds"]!.split(","), (id) => store.owned(owner, id as AgentId))

      const prepare = Effect.fn("AgentUpgrades.prepare")(function*(owner: Owner, requestId: string) {
        const existing = yield* signing.findPrepared(owner, requestId, (payload) => payload["action"] === "upgradeAll")
        if (Option.isSome(existing)) return yield* toUpgrade(existing.value, yield* agentsOf(owner, existing.value))

        const behind = (yield* store.list(owner))
          .filter((agent) => agent.status === "active" && agent.upgrade !== null)
          .slice(0, MAX_AGENTS_UPGRADED)
        if (behind.length === 0) return yield* new Conflict({ reason: "agentsUpToDate" })
        const rows = yield* Effect.forEach(behind, (agent) => store.owned(owner, agent.id))

        // Each agent's next session: its rules, key and end as they are, on the current contracts.
        const now = yield* DateTime.now
        const moves = yield* db.transaction((tx) =>
          Effect.forEach(rows, (row) =>
            Effect.gen(function*() {
              const current = yield* sessions.get(row.currentSessionId)
              const next = yield* sessions.insert(tx, {
                agentId: row.id,
                lane: row.lane,
                spec: current.spec,
                sessionKey: current.sessionKey,
                permissionId: current.permissionId,
                validUntil: current.validUntil!,
                createdBy: "owner",
                now,
                contracts: nextContracts(deployment, current)
              })
              const { calls } = changeCalls(deployment, Grant.parse(current.grant!), {
                agent: { key: agentKey(row.id), lane: row.lane },
                before: { spec: current.spec, contracts: contractsOf(current) },
                after: { spec: next.spec, contracts: contractsOf(next) }
              })
              return { sessionId: next.id, calls }
            }))
        ).pipe(Effect.orDie)

        const request = yield* signing.create(owner, {
          requestId,
          kind: "agentsUpgrade",
          payload: {
            action: "upgradeAll",
            agentIds: rows.map((row) => row.id).join(","),
            sessionIds: moves.map((move) => move.sessionId).join(",")
          },
          calls: moves.flatMap((move) => move.calls)
        })
        return yield* toUpgrade(request, rows)
      })

      const confirm = Effect.fn("AgentUpgrades.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "agentsUpgrade", credential)
        const rows = yield* agentsOf(owner, request)
        const sessionIds = request.payload["sessionIds"]!.split(",")
        // Every one must still be where it was when the operation was prepared, or it would swap policies that are no
        // longer the session's.
        const next = rows.map((row) => transition(row.status, { _tag: "Sent", action: "update" }))
        if (next.some(Result.isFailure)) return yield* new Conflict({ reason: "agentBusy" })

        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "owner",
          priority: "yours"
        })
        const agents: Array<Agent> = []
        for (const [index, row] of rows.entries()) {
          // Its trades not sent yet were decided against the guard on its way out.
          yield* intents.cancelAgentIntents(row.id)
          yield* sessions.save(sessionIds[index]!, { status: "locking", userOpHash })
          agents.push(
            yield* store.save(row, {
              status: Result.getOrThrow(next[index]!),
              pendingSessionId: sessionIds[index] as AgentRow["pendingSessionId"]
            })
          )
          yield* requests.follow(row.id, passkey)
        }
        return agents
      })

      return AgentUpgrades.of({ prepare, confirm })
    })
  )
}
