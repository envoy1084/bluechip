import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { registerCall } from "@bluechip/chain/ens/Erc8004"
import {
  agentKey,
  changeCalls,
  changedGrant,
  lockCalls,
  lockedGrant,
  removeSessionCalls,
  revokeCalls
} from "@bluechip/chain/policies/Session"
import {
  type Agent,
  type AgentAction,
  AgentRequest,
  AgentsRemoval,
  type ForeignSession,
  SESSION_DAYS,
  transition
} from "@bluechip/domain/agents/Agent"
import { agentArtSeed } from "@bluechip/domain/art/Art"
import {
  Conflict,
  InvalidSpec,
  type LimitReached,
  type NotFound,
  type SignatureRejected,
  type Unavailable
} from "@bluechip/domain/Errors"
import type { AgentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { registrationUriOf } from "@bluechip/domain/names/Erc8004"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { checkSpec, complete } from "@bluechip/domain/policies/Catalog"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Session from "@namera-ai/sdk/Session"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import type { Hex } from "viem"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { IntentStore } from "../intents/IntentStore.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { SavedTemplates } from "../policies/SavedTemplates.ts"
import { OwnerOperations, type OwnerPasskey } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { AgentSessions, contractsOf, nameraSession, nextContracts } from "./AgentSessions.ts"
import { type AgentRow, AgentStore } from "./AgentStore.ts"
import { ForeignSessions } from "./ForeignSessions.ts"

type AgentInput = {
  readonly requestId: string
  readonly name: string
  readonly template: string | null
  readonly spec: AgentSpec
  /** The public agent it copies, by name. */
  readonly copiedFrom?: string | undefined
  /** Whether its lock also lists it on ERC-8004. */
  readonly listOnErc8004?: boolean | undefined
}

/**
 * Changes to agents that the account's passkey signs. Creating one prepares its lock (an owner operation enabling a
 * Namera session compiled from its spec); a change of policies, a renewal (the same key and policies, 90 more days) or a removal
 * prepares the operation that does it; and `confirm` sends what the passkey signed. Each lock, change and renewal is a
 * session in the agent's history, locked on the deployment's current contracts: a change or renewal of an agent whose
 * session runs on earlier ones moves it, carrying what it spent and lost today. Operations are followed to their receipt in
 * the background (and again after a restart); the agent then moves on (`transition`) and the owner gets
 * `AgentChanged`.
 */
export class AgentRequests extends Context.Service<AgentRequests, {
  readonly create: (
    owner: Owner,
    input: AgentInput
  ) => Effect.Effect<AgentRequest, LimitReached | InvalidSpec | Conflict | NotFound | Unavailable>
  readonly lock: (
    owner: Owner,
    id: AgentId,
    requestId: string
  ) => Effect.Effect<AgentRequest, LimitReached | NotFound | Conflict | Unavailable>
  readonly change: (
    owner: Owner,
    id: AgentId,
    input: { readonly requestId: string; readonly spec: AgentSpec }
  ) => Effect.Effect<AgentRequest, LimitReached | InvalidSpec | NotFound | Conflict | Unavailable>
  readonly renew: (
    owner: Owner,
    id: AgentId,
    requestId: string
  ) => Effect.Effect<AgentRequest, LimitReached | NotFound | Conflict | Unavailable>
  readonly remove: (
    owner: Owner,
    id: AgentId,
    requestId: string
  ) => Effect.Effect<Agent | AgentRequest, NotFound | Conflict | Unavailable>
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Agent, NotFound | Conflict | SignatureRejected | Unavailable>
  /** Prepares one owner operation that revokes the session of every agent that has one (the kill switch's removal). */
  readonly removeAll: (
    owner: Owner,
    requestId: string
  ) => Effect.Effect<AgentsRemoval, NotFound | Conflict | Unavailable>
  /** Sends the removal of every agent the passkey signed. */
  readonly confirmRemoveAll: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<ReadonlyArray<Agent>, NotFound | Conflict | SignatureRejected | Unavailable>
  /** Follows the agent's owner operation in flight to its receipt, in the background, then settles the agent. */
  readonly follow: (agentId: AgentRow["id"], passkey: OwnerPasskey) => Effect.Effect<void>
}>()("@bluechip/server/AgentRequests") {
  static readonly layer = Layer.effect(
    AgentRequests,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const config = yield* AppConfig
      const owners = yield* Accounts
      const store = yield* AgentStore
      const entitlements = yield* Entitlements
      const sessions = yield* AgentSessions
      const templates = yield* SavedTemplates
      const intents = yield* IntentStore
      const operations = yield* OwnerOperations
      const foreignSessions = yield* ForeignSessions
      const signing = yield* SigningRequests
      const scope = yield* Effect.scope

      const toRequest = Effect.fnUntraced(function*(request: SigningRequestRow, row: AgentRow) {
        return new AgentRequest({
          id: request.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(request),
          action: request.payload["action"] as AgentAction,
          agent: yield* store.toAgent(row),
          deploysAccount: request.deploysAccount,
          expiresAt: request.expiresAt
        })
      })

      // The request prepared under this request id for the same agent and action, if any.
      const prepared = Effect.fnUntraced(
        function*(owner: Owner, requestId: string, row: AgentRow, action: AgentAction) {
          const existing = yield* signing.findPrepared(
            owner,
            requestId,
            (payload) => payload["agentId"] === row.id && payload["action"] === action
          )
          return Option.isSome(existing) ? Option.some(yield* toRequest(existing.value, row)) : Option.none()
        }
      )

      const requireValid = (spec: AgentSpec) => {
        const problems = checkSpec(spec)
        return problems.length === 0 ? Effect.void : Effect.fail(new InvalidSpec({ problems }))
      }

      // Locks, changes and renewals are sponsored owner operations: the month's installs count them once signed, and
      // one past the month's isn't prepared for a signature.
      const installWithin = Effect.fnUntraced(function*(owner: Owner) {
        yield* entitlements.check(
          owner.id,
          "sessions.installsPerMonth",
          yield* entitlements.used(owner.id, "sessions.installs")
        )
      })

      const prepare = Effect.fnUntraced(function*(
        owner: Owner,
        row: AgentRow,
        request: {
          readonly requestId: string
          readonly action: AgentAction
          readonly sessionId?: string | undefined
          readonly calls: ReadonlyArray<{ readonly to: Hex; readonly data: Hex }>
        }
      ) {
        if (request.action !== "remove") yield* installWithin(owner)
        const created = yield* signing.create(owner, {
          requestId: request.requestId,
          kind: "agent",
          payload: {
            agentId: row.id,
            action: request.action,
            ...(request.sessionId === undefined ? {} : { sessionId: request.sessionId })
          },
          calls: request.calls
        })
        return yield* toRequest(created, row)
      })

      // A draft's session, given a fresh 90 days, and the owner operation that locks it.
      // With `list`, the lock also lists the agent on ERC-8004 from the account (where the deployment offers it), so
      // listing at creation takes no second Face ID; the listing is recorded once the lock lands.
      const prepareLock = Effect.fnUntraced(function*(owner: Owner, row: AgentRow, requestId: string, list = false) {
        const draft = yield* sessions.get(row.pendingSessionId)
        const validUntil = DateTime.add(yield* DateTime.now, { days: SESSION_DAYS })
        const session = nameraSession(deployment, { ...draft, validUntil }, row.lane)
        yield* sessions.save(draft.id, { validUntil, permissionId: Session.getPermissionId(session) })
        const registry = deployment.erc8004?.identityRegistry
        const listing = list && registry !== undefined ?
          [registerCall(registry, registrationUriOf(config.apiOrigin, agentArtSeed(owner.account, row.lane)))] :
          []
        return yield* prepare(owner, row, {
          requestId,
          action: "lock",
          sessionId: draft.id,
          calls: [...lockCalls(session), ...listing]
        })
      })

      // What an operation that landed (or not) does to the agent and its sessions.
      const settle = Effect.fnUntraced(function*(agentId: AgentRow["id"], passkey: OwnerPasskey) {
        const row = yield* store.get(agentId)
        if (row === undefined) return
        const sending = yield* sessions.get(row.status === "removing" ? row.currentSessionId : row.pendingSessionId)
        const outcome = yield* operations.wait(passkey, sending.userOpHash as Hex).pipe(Effect.result)
        // The wait takes up to 2 minutes, and every server follows every operation in flight when it starts: act only
        // if the agent is still where it was, or this would undo what another server (or a later change) did. The save
        // checks it again as it writes (`ifUnchanged`), so of two servers settling at once, one tells it.
        const latest = yield* store.get(agentId)
        const unchanged = latest !== undefined && latest.status === row.status &&
          latest.pendingSessionId === row.pendingSessionId && latest.currentSessionId === row.currentSessionId
        if (!unchanged) return
        const landed = outcome._tag === "Success" && outcome.success.success
        const next = transition(row.status, { _tag: landed ? "Landed" : "Failed" })
        if (Result.isFailure(next)) return yield* Effect.logWarning(`Agent ${row.id}: ${next.failure}`)

        const now = yield* DateTime.now
        if (!landed) {
          // A renewal or removal of an expired agent that failed leaves it expired: its session is still past its end.
          const current = row.currentSessionId === null ? undefined : yield* sessions.get(row.currentSessionId)
          const ended = current?.validUntil != null && DateTime.isLessThan(current.validUntil, now)
          yield* sessions.save(sending.id, {
            status: row.status === "locking"
              ? "draft"
              : row.status === "removing"
              ? (ended ? "expired" : "active")
              : "failed",
            userOpHash: null
          })
          const back = ended ? transition(next.success, { _tag: "Expired" }) : next
          return yield* store.save(row, {
            status: Result.getOrElse(back, () => next.success),
            ...(row.status === "updating" ? { pendingSessionId: null } : {})
          }, { ifUnchanged: true })
        }

        const userOpHash = sending.userOpHash!
        if (row.status === "removing") {
          yield* sessions.save(sending.id, { status: "revoked", endedAt: now, userOpHash: null })
          return yield* store.save(row, { status: next.success }, {
            landed: { userOpHash, session: sending, replaced: undefined },
            ifUnchanged: true
          })
        }

        const current = row.currentSessionId === null ? undefined : yield* sessions.get(row.currentSessionId)
        // A change or renewal keeps the session's key and permission: its grant is the current one, changed.
        const grant = current !== undefined ?
          changedGrant(
            Grant.parse(current.grant!),
            changeCalls(deployment, Grant.parse(current.grant!), {
              agent: { key: agentKey(row.id), lane: row.lane },
              before: { spec: current.spec, contracts: contractsOf(current) },
              after: { spec: sending.spec, contracts: contractsOf(sending) },
              validUntil: Math.floor(DateTime.toEpochMillis(sending.validUntil!) / 1000)
            }).session
          ) :
          yield* lockedGrant(yield* operations.account(passkey), nameraSession(deployment, sending, row.lane)).pipe(
            Effect.provideService(ChainClient, chain)
          )
        yield* sessions.save(sending.id, {
          status: "active",
          grant: Grant.serialize(grant),
          installedAt: now,
          userOpHash: null
        })
        // A renewed expired session keeps its status and end in the history.
        if (current !== undefined && current.status !== "expired") {
          yield* sessions.save(current.id, { status: "replaced", endedAt: now })
        }
        return yield* store.save(
          row,
          { status: next.success, currentSessionId: sending.id, pendingSessionId: null },
          { landed: { userOpHash, session: sending, replaced: current }, ifUnchanged: true }
        )
      }, Effect.catchTag("ChainError", (error) => Effect.logWarning("Agent settle failed", error)))

      const track = (agentId: AgentRow["id"], passkey: OwnerPasskey) =>
        settle(agentId, passkey).pipe(
          Effect.catch((error) => Effect.logWarning(`Agent ${agentId} settle failed`, error)),
          Effect.forkIn(scope),
          Effect.asVoid
        )

      for (const row of yield* store.inFlight) {
        yield* track(row.id, yield* owners.ownerPasskey(row.userId as UserId))
      }

      const create = Effect.fn("AgentRequests.create")(function*(owner: Owner, input: AgentInput) {
        const spec = complete(input.spec)
        yield* requireValid(spec)
        const existing = yield* signing.findPrepared(owner, input.requestId, (payload) => payload["action"] === "lock")
        if (Option.isSome(existing)) {
          const row = yield* store.owned(owner, existing.value.payload["agentId"] as AgentId)
          return yield* toRequest(existing.value, row)
        }
        if (input.template !== null) yield* templates.requireExists(owner, input.template)
        // Refused before the agent is made, so a refusal leaves no draft behind.
        yield* installWithin(owner)

        const row = yield* store.create(owner, {
          name: input.name,
          template: input.template,
          spec,
          copiedFrom: input.copiedFrom
        })
        return yield* prepareLock(owner, row, input.requestId, input.listOnErc8004 === true)
      })

      const lock = Effect.fn("AgentRequests.lock")(function*(owner: Owner, id: AgentId, requestId: string) {
        const row = yield* store.owned(owner, id)
        const existing = yield* prepared(owner, requestId, row, "lock")
        if (Option.isSome(existing)) return existing.value
        if (row.status !== "draft") return yield* new Conflict({ reason: "agentBusy" })
        return yield* prepareLock(owner, row, requestId)
      })

      const change = Effect.fn("AgentRequests.change")(function*(
        owner: Owner,
        id: AgentId,
        input: { readonly requestId: string; readonly spec: AgentSpec }
      ) {
        const row = yield* store.owned(owner, id)
        const existing = yield* prepared(owner, input.requestId, row, "update")
        if (Option.isSome(existing)) return existing.value
        if (row.status !== "active") return yield* new Conflict({ reason: "agentBusy" })
        const spec = complete(input.spec)
        yield* requireValid(spec)

        const current = yield* sessions.get(row.currentSessionId)
        const now = yield* DateTime.now
        const session = yield* db.transaction((tx) =>
          sessions.insert(tx, {
            agentId: row.id,
            lane: row.lane,
            spec,
            sessionKey: current.sessionKey,
            permissionId: current.permissionId,
            validUntil: current.validUntil!,
            createdBy: "owner",
            now,
            contracts: nextContracts(deployment, current)
          })
        ).pipe(Effect.orDie)
        const { calls } = changeCalls(deployment, Grant.parse(current.grant!), {
          agent: { key: agentKey(row.id), lane: row.lane },
          before: { spec: current.spec, contracts: contractsOf(current) },
          after: { spec, contracts: contractsOf(session) }
        })
        return yield* prepare(owner, row, {
          requestId: input.requestId,
          action: "update",
          sessionId: session.id,
          calls
        })
      })

      const renew = Effect.fn("AgentRequests.renew")(function*(owner: Owner, id: AgentId, requestId: string) {
        const row = yield* store.owned(owner, id)
        const existing = yield* prepared(owner, requestId, row, "renew")
        if (Option.isSome(existing)) return existing.value
        if (row.status !== "active" && row.status !== "expired") return yield* new Conflict({ reason: "agentBusy" })

        const current = yield* sessions.get(row.currentSessionId)
        const now = yield* DateTime.now
        const session = yield* db.transaction((tx) =>
          sessions.insert(tx, {
            agentId: row.id,
            lane: row.lane,
            // Its policies, with bluechip's hidden ones as they are today (a raised gas budget, say).
            spec: complete(current.spec),
            sessionKey: current.sessionKey,
            permissionId: current.permissionId,
            validUntil: DateTime.add(now, { days: SESSION_DAYS }),
            createdBy: "owner",
            now,
            contracts: nextContracts(deployment, current)
          })
        ).pipe(Effect.orDie)
        const { calls } = changeCalls(deployment, Grant.parse(current.grant!), {
          agent: { key: agentKey(row.id), lane: row.lane },
          before: { spec: current.spec, contracts: contractsOf(current) },
          after: { spec: session.spec, contracts: contractsOf(session) },
          validUntil: Math.floor(DateTime.toEpochMillis(session.validUntil!) / 1000)
        })
        return yield* prepare(owner, row, { requestId, action: "renew", sessionId: session.id, calls })
      })

      const remove = Effect.fn("AgentRequests.remove")(function*(owner: Owner, id: AgentId, requestId: string) {
        const row = yield* store.owned(owner, id)
        if (row.status === "draft") {
          return yield* store.save(row, { status: Result.getOrThrow(transition(row.status, { _tag: "Discarded" })) })
        }
        const existing = yield* prepared(owner, requestId, row, "remove")
        if (Option.isSome(existing)) return existing.value
        if (row.status !== "active" && row.status !== "expired") return yield* new Conflict({ reason: "agentBusy" })

        const current = yield* sessions.get(row.currentSessionId)
        return yield* prepare(owner, row, {
          requestId,
          action: "remove",
          calls: revokeCalls(Grant.parse(current.grant!))
        }).pipe(
          // A removal isn't an install: never checked, never refused.
          Effect.catchTag("LimitReached", Effect.die)
        )
      })

      const confirm = Effect.fn("AgentRequests.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "agent", credential)
        const action = request.payload["action"] as AgentAction
        const row = yield* store.owned(owner, request.payload["agentId"] as AgentId)
        const next = transition(row.status, { _tag: "Sent", action })
        if (Result.isFailure(next)) return yield* new Conflict({ reason: "agentBusy" })

        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          // Pausing and removing protect the account: never waiting on a budget.
          kind: action === "remove" ? "safety" : "owner",
          priority: action === "remove" ? "safety" : "yours"
        })
        // Counted once it's sent, once per signed request; checked when it was prepared, so never refused now.
        if (action !== "remove") {
          yield* entitlements.consume(owner.id, "sessions.installs", 1, { fact: request.id, limited: false }).pipe(
            Effect.catchTag("LimitReached", Effect.die)
          )
        }
        // Its trades not sent yet were decided against the policies on their way out.
        if (action !== "lock") yield* intents.cancelAgentIntents(row.id)
        const sessionId = action === "remove" ? row.currentSessionId! : request.payload["sessionId"]!
        yield* sessions.save(sessionId, action === "remove" ? { userOpHash } : { status: "locking", userOpHash })
        const agent = yield* store.save(row, {
          status: next.success,
          ...(action === "update" || action === "renew"
            ? { pendingSessionId: sessionId as AgentRow["pendingSessionId"] }
            : {})
        })
        yield* track(row.id, passkey)
        return agent
      })

      // A comma-separated list from a request's payload; empty for none.
      const idsOf = (list: string | undefined) => list === undefined || list === "" ? [] : list.split(",")

      // Every agent with a session in force (active or past its end), in the order they were made.
      const removable = Effect.fnUntraced(function*(owner: Owner) {
        const all = yield* store.list(owner)
        const ids = all.filter((agent) => agent.status === "active" || agent.status === "expired").map((a) => a.id)
        return yield* Effect.forEach(ids, (id) => store.owned(owner, id))
      })

      const toRemoval = Effect.fnUntraced(function*(
        request: SigningRequestRow,
        rows: ReadonlyArray<AgentRow>,
        foreign: ReadonlyArray<ForeignSession>
      ) {
        return new AgentsRemoval({
          id: request.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(request),
          agents: yield* Effect.forEach(rows, store.toAgent),
          foreign,
          expiresAt: request.expiresAt
        })
      })

      // Sessions bluechip didn't make go with the agents: removed by permission id, since there's no grant for them.
      const removeAll = Effect.fn("AgentRequests.removeAll")(function*(owner: Owner, requestId: string) {
        const foreign = yield* foreignSessions.list(owner.id)
        const existing = yield* signing.findPrepared(owner, requestId, (payload) => payload["action"] === "removeAll")
        if (Option.isSome(existing)) {
          const ids = idsOf(existing.value.payload["agentIds"])
          const removed = idsOf(existing.value.payload["foreign"])
          return yield* toRemoval(
            existing.value,
            yield* Effect.forEach(ids, (id) => store.owned(owner, id as AgentId)),
            foreign.filter((session) => removed.includes(session.permissionId))
          )
        }
        const rows = yield* removable(owner)
        if (rows.length === 0 && foreign.length === 0) return yield* new Conflict({ reason: "nothingToRemove" })

        const calls = yield* Effect.forEach(
          rows,
          (row) => Effect.map(sessions.get(row.currentSessionId), (current) => revokeCalls(Grant.parse(current.grant!)))
        )
        const request = yield* signing.create(owner, {
          requestId,
          kind: "agents",
          payload: {
            action: "removeAll",
            agentIds: rows.map((row) => row.id).join(","),
            foreign: foreign.map((session) => session.permissionId).join(",")
          },
          calls: [...calls.flat(), ...removeSessionCalls(foreign.map((session) => session.permissionId as Hex))]
        })
        return yield* toRemoval(request, rows, foreign)
      })

      const confirmRemoveAll = Effect.fn("AgentRequests.confirmRemoveAll")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "agents", credential)
        const rows = yield* Effect.forEach(
          idsOf(request.payload["agentIds"]),
          (agentId) => store.owned(owner, agentId as AgentId)
        )
        // Every one must still be where it was when the operation was prepared, or the operation revokes the wrong
        // sessions.
        const next = rows.map((row) => transition(row.status, { _tag: "Sent", action: "remove" }))
        if (next.some(Result.isFailure)) return yield* new Conflict({ reason: "agentBusy" })

        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "safety",
          priority: "safety"
        })
        const agents: Array<Agent> = []
        for (const [index, row] of rows.entries()) {
          yield* intents.cancelAgentIntents(row.id)
          yield* sessions.save(row.currentSessionId!, { userOpHash })
          agents.push(yield* store.save(row, { status: Result.getOrThrow(next[index]!) }))
          yield* track(row.id, passkey)
        }
        // The sessions bluechip didn't make are read again once the removal lands, so they stop being listed.
        if (idsOf(request.payload["foreign"]).length > 0) {
          yield* operations.wait(passkey, userOpHash).pipe(
            Effect.andThen(foreignSessions.check({ userId: owner.id })),
            Effect.catch((error) => Effect.logWarning("Foreign sessions weren't read again after a removal", error)),
            Effect.forkIn(scope)
          )
        }
        return agents
      })

      return AgentRequests.of({
        create,
        lock,
        change,
        renew,
        remove,
        confirm,
        removeAll,
        confirmRemoveAll,
        follow: track
      })
    })
  )
}
