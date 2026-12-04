import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Agent, SESSION_DAYS } from "@bluechip/domain/agents/Agent"
import { usdBucket } from "@bluechip/domain/analytics/Buckets"
import { LimitReached, NotFound } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { AgentId, UserId } from "@bluechip/domain/Ids"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { compareSpecs } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { scopeOf } from "@bluechip/domain/policies/Scope"
import { TEMPLATES } from "@bluechip/domain/policies/Templates"
import { trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { usesAggregator, venues } from "@bluechip/domain/policies/Venues"
import * as Grant from "@namera-ai/sdk/Grant"
import { and, asc, count as countRows, eq, inArray, isNull, lt, max, ne, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Struct from "effect/Struct"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { AgentsCreated, AgentsLifecycle, AgentsLocked, AgentsMoved, count } from "../../platform/telemetry/Metrics.ts"
import { users } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { automations } from "../automations/tables.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { AgentSessions, type SessionRow } from "./AgentSessions.ts"
import { agents, agentSessions } from "./tables.ts"

export type AgentRow = typeof agents.$inferSelect

/**
 * An agent as the API returns it, from its row and its sessions: the policies in force (a draft's are the ones it will
 * lock), a change on its way, and whether its session runs on contracts older than `currentVersion`.
 */
const toAgent = (row: AgentRow, sessions: ReadonlyArray<SessionRow>, currentVersion: string): Agent => {
  const current = sessions.find((session) => session.id === row.currentSessionId)
  const pending = sessions.find((session) => session.id === row.pendingSessionId)
  const inForce = current ?? pending!
  return new Agent({
    id: row.id as AgentId,
    name: row.name,
    template: row.templateId,
    status: row.status,
    paused: row.paused,
    lane: row.lane,
    scope: scopeOf(inForce.spec.policies),
    spec: inForce.spec,
    pendingSpec: current !== undefined && pending !== undefined ? pending.spec : null,
    lockedUntil: current?.validUntil ?? null,
    upgrade: current === undefined || current.contractsVersion === currentVersion
      ? null
      : { from: current.contractsVersion, to: currentVersion },
    createdAt: row.createdAt
  })
}

/** What made a saved change: the owner operation that landed it, and who paused an agent. */
export interface SaveOptions {
  readonly landed?: {
    readonly userOpHash: string
    /** The session that landed, and the one it replaced (`undefined` for a first lock). */
    readonly session: SessionRow
    readonly replaced: SessionRow | undefined
  } | undefined
  readonly by?: "owner" | "system" | undefined
  /**
   * Saves only while the agent is still as `row` was read (its status and sessions): when another server, or a later
   * change, moved it on meanwhile, nothing is written or told.
   */
  readonly ifUnchanged?: boolean | undefined
}

/** The agents table: each agent's row, read as the API returns it, and saved with word to its owner. */
// A built-in template by its id; a template of your own as `saved`; none as `custom`, so the metrics stay few.
const templateOf = (template: string | null) =>
  template === null ? "custom" : template in TEMPLATES ? template : "saved"

// A spec as analytics sees it: its policies' ids, and its limits as ranges.
const specFacts = (spec: AgentSpec) => {
  const trading = configOf(spec.policies, trade)
  const size = configOf(spec.policies, tradeSize)
  const where = configOf(spec.policies, venues)?.venues ?? []
  const dollars = (value: bigint | undefined) => value === undefined ? 0 : Number(value) / 1e6
  return {
    policies: spec.policies.map((entry) => entry.id),
    venues: where,
    direction: trading?.direction ?? "buy",
    where: usesAggregator({ venues: where }) ? "best_price" as const : "aerodrome" as const,
    trades_while_closed: trading?.tradeWhilePaused ?? false,
    max_per_trade_bucket: usdBucket(dollars(size?.maxPerTrade)),
    daily_budget_bucket: usdBucket(dollars(trading?.dailyBudget)),
    stocks_count: trading?.stocks.length ?? 0
  }
}

export class AgentStore extends Context.Service<AgentStore, {
  /** A new draft agent, with its first session (a new key, valid for 90 days) waiting to be locked. */
  readonly create: (owner: Owner, input: {
    readonly name: string
    readonly template: string | null
    readonly spec: AgentSpec
    /** The public agent it copies, by name: told as `AgentCopied`. */
    readonly copiedFrom?: string | undefined
  }) => Effect.Effect<AgentRow, LimitReached>
  /** The owner's agent with this id. */
  readonly owned: (owner: Owner, id: AgentId) => Effect.Effect<AgentRow, NotFound>
  readonly get: (id: AgentRow["id"]) => Effect.Effect<AgentRow | undefined>
  /** The agent, its session in force when it has one, and whether it may trade now (active, not paused). */
  readonly tradingState: (id: string) => Effect.Effect<{
    readonly agent: AgentRow | undefined
    readonly session: SessionRow | undefined
    readonly canTrade: boolean
  }>
  /** The owner's agents not removed, oldest first. */
  readonly list: (owner: Owner) => Effect.Effect<ReadonlyArray<Agent>>
  /** The owner's agents that can trade (or are on their way to), paused or not. */
  readonly running: (owner: Owner, paused: boolean) => Effect.Effect<ReadonlyArray<AgentRow>>
  /** Active agents whose session ended before `now`: everyone's, or one user's. */
  readonly pastEnd: (now: DateTime.Utc, userId?: UserId | undefined) => Effect.Effect<ReadonlyArray<AgentRow>>
  /** Agents with an owner operation on its way, to follow after a restart. */
  readonly inFlight: Effect.Effect<ReadonlyArray<AgentRow>>
  readonly toAgent: (row: AgentRow) => Effect.Effect<Agent>
  /**
   * Saves changes to an agent, with its audit entry and event in the same transaction, and tells its owner
   * (`AgentChanged`). `landed` is the owner operation that made the change, when one did (a lock, a change, a renewal
   * or a removal).
   */
  readonly save: (row: AgentRow, changes: Partial<AgentRow>, options?: SaveOptions) => Effect.Effect<Agent>
}>()("@bluechip/server/AgentStore") {
  static readonly layer = Layer.effect(
    AgentStore,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const entitlements = yield* Entitlements
      const live = yield* LiveEvents
      const audit = yield* AuditLog
      const sessions = yield* AgentSessions
      const analytics = yield* Analytics
      const deployment = yield* ChainDeployment

      const create = Effect.fn("AgentStore.create")(function*(owner: Owner, input: {
        readonly name: string
        readonly template: string | null
        readonly spec: AgentSpec
        readonly copiedFrom?: string | undefined
      }) {
        const id = typeid("agent").toString() as `agent_${string}`
        const now = yield* DateTime.now
        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            // The account's next lane, with its owner's row locked so two agents made at once get two lanes.
            yield* tx.select({ id: users.id }).from(users).where(eq(users.id, owner.id as `user_${string}`))
              .for("update")
            const [last] = yield* tx.select({ lane: max(agents.lane) }).from(agents)
              .where(eq(agents.userId, owner.id as `user_${string}`))
            const lane = last?.lane === null || last?.lane === undefined ? 0 : last.lane + 1
            const [live] = yield* tx.select({ count: countRows() }).from(agents)
              .where(and(eq(agents.userId, owner.id as `user_${string}`), ne(agents.status, "removed")))
            yield* entitlements.check(owner.id, "agents.max", live?.count ?? 0)
            if (lane >= Grant.lanes) return yield* Effect.die(new Error(`account ${owner.id} has no lane left`))

            yield* tx.insert(agents).values({
              id,
              userId: owner.id as `user_${string}`,
              lane,
              name: input.name,
              templateId: input.template,
              status: "draft",
              createdAt: now,
              updatedAt: now
            })
            const session = yield* sessions.insert(tx, {
              agentId: id,
              lane,
              spec: input.spec,
              sessionKey: yield* sessions.newKey(tx, id, now),
              permissionId: null,
              validUntil: DateTime.add(now, { days: SESSION_DAYS }),
              createdBy: "owner",
              now
            })
            const [inserted] = yield* tx.update(agents).set({ pendingSessionId: session.id })
              .where(eq(agents.id, id)).returning()
            yield* events.append(tx, {
              _tag: "AgentCreated",
              agentId: id as AgentId,
              template: input.template,
              lane
            }, { userId: owner.id, account: null })
            if (input.copiedFrom !== undefined) {
              yield* events.append(tx, { _tag: "AgentCopied", agentId: id as AgentId, from: input.copiedFrom }, {
                userId: owner.id,
                account: null
              })
            }
            return inserted!
          })
        ).pipe(
          // Past the plan's agents: refused, nothing made; anything else from the database is a defect.
          Effect.catch((error) => error instanceof LimitReached ? Effect.fail(error) : Effect.die(error)),
          Effect.tap(count(AgentsCreated, { template: templateOf(input.template) })),
          Effect.tap((row) =>
            input.copiedFrom === undefined ?
              Effect.void :
              analytics.capture(owner.id, { _tag: "agent_copied" }, { id: row.id, at: now })
          ),
          Effect.tap((row) =>
            analytics.capture(owner.id, {
              _tag: "agent_created",
              template: templateOf(input.template),
              ...specFacts(input.spec)
            }, { id: row.id, at: now })
          )
        )
      })

      const owned = Effect.fn("AgentStore.owned")(function*(owner: Owner, id: AgentId) {
        const [row] = yield* db.select().from(agents)
          .where(and(eq(agents.id, id as `agent_${string}`), eq(agents.userId, owner.id as `user_${string}`)))
          .pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "agent", id })
        return row
      })

      const get = Effect.fn("AgentStore.get")(function*(id: AgentRow["id"]) {
        const [row] = yield* db.select().from(agents).where(eq(agents.id, id)).pipe(Effect.orDie)
        return row
      })

      const tradingState = Effect.fn("AgentStore.tradingState")(function*(id: string) {
        const agent = yield* get(id as AgentRow["id"])
        const current = agent?.currentSessionId == null ? undefined : yield* sessions.get(agent.currentSessionId)
        const session = current?.status === "active" ? current : undefined
        return { agent, session, canTrade: agent?.status === "active" && !agent.paused && session !== undefined }
      })

      const list = Effect.fn("AgentStore.list")(function*(owner: Owner) {
        const rows = yield* db.select().from(agents)
          .where(and(eq(agents.userId, owner.id as `user_${string}`), ne(agents.status, "removed")))
          .orderBy(asc(agents.createdAt)).pipe(Effect.orDie)
        const all = yield* sessions.ofAgents(rows.map((row) => row.id))
        return rows.map((row) =>
          toAgent(row, all.filter((session) => session.agentId === row.id), deployment.contracts.current)
        )
      })

      const running = Effect.fn("AgentStore.running")(function*(owner: Owner, paused: boolean) {
        return yield* db.select().from(agents).where(and(
          eq(agents.userId, owner.id as `user_${string}`),
          inArray(agents.status, ["locking", "active", "updating", "removing"]),
          eq(agents.paused, paused)
        )).pipe(Effect.orDie)
      })

      const pastEnd = Effect.fn("AgentStore.pastEnd")(function*(now: DateTime.Utc, userId?: UserId | undefined) {
        const rows = yield* db.select({ agent: agents }).from(agents)
          .innerJoin(agentSessions, eq(agentSessions.id, agents.currentSessionId))
          .where(and(
            eq(agents.status, "active"),
            lt(agentSessions.validUntil, now),
            userId === undefined ? undefined : eq(agents.userId, userId as `user_${string}`)
          )).pipe(Effect.orDie)
        return rows.map(({ agent }) => agent)
      })

      const inFlight = db.select().from(agents).where(inArray(agents.status, ["locking", "updating", "removing"])).pipe(
        Effect.orDie
      )

      const agentOf = Effect.fn("AgentStore.toAgent")(function*(row: AgentRow) {
        return toAgent(row, yield* sessions.ofAgents([row.id]), deployment.contracts.current)
      })

      // The agents' metrics for a move from `row` to `updated`: a lock that landed or failed, or a change of life.
      const measure = Effect.fnUntraced(function*(
        row: AgentRow,
        updated: AgentRow,
        change: string | undefined,
        landed: SaveOptions["landed"]
      ) {
        const template = templateOf(row.templateId)
        const from = landed?.replaced?.contractsVersion
        if (updated.status === "active" && from !== undefined && from !== landed!.session.contractsVersion) {
          const to = landed!.session.contractsVersion
          yield* count(AgentsMoved, { to })
          yield* analytics.capture(row.userId as UserId, {
            _tag: "agent_moved",
            template,
            from_version: from,
            to_version: to
          }, { id: `${row.id}:${landed!.session.id}:moved`, at: updated.updatedAt })
        }
        if (row.status === "locking" && updated.status !== "locking") {
          yield* count(AgentsLocked, { template, outcome: updated.status === "active" ? "locked" : "failed" })
        }
        const lifecycle = updated.paused !== row.paused
          ? (updated.paused ? "paused" : "resumed")
          : change === "renewed"
          ? "renewed"
          : updated.status === row.status
          ? undefined
          : updated.status === "removed" || updated.status === "expired"
          ? updated.status
          : row.status === "updating" && updated.status === "active"
          ? "changed"
          : undefined
        if (lifecycle !== undefined) yield* count(AgentsLifecycle, { change: lifecycle })
        yield* tell(row, updated, lifecycle)
      })

      // The agents' analytics events for the same move, with the owner's agent counts.
      const tell = Effect.fnUntraced(function*(row: AgentRow, updated: AgentRow, lifecycle: string | undefined) {
        const locked = row.status === "locking" && updated.status !== "locking"
        if (!locked && lifecycle === undefined) return
        const userId = row.userId as UserId
        const template = templateOf(row.templateId)
        const fact = {
          id: `${row.id}:${updated.status}:${DateTime.formatIso(updated.updatedAt)}`,
          at: updated.updatedAt
        }

        const [counts] = yield* db.select({
          agents: countRows(),
          active: countRows(sql`case when ${agents.status} = 'active' and not ${agents.paused} then 1 end`),
          everLocked: countRows(agents.currentSessionId)
        }).from(agents).where(
          and(eq(agents.userId, row.userId), ne(agents.status, "removed"), ne(agents.status, "draft"))
        )
          .pipe(Effect.orDie)
        const set = { agents_count: counts?.agents ?? 0, active_agents_count: counts?.active ?? 0 }

        if (locked && updated.status === "active") {
          const session = yield* sessions.get(updated.currentSessionId)
          yield* analytics.capture(userId, {
            _tag: "agent_locked",
            template,
            ...Struct.pick(specFacts(session.spec), [
              "policies",
              "venues",
              "direction",
              "where",
              "trades_while_closed"
            ]),
            is_first: (counts?.everLocked ?? 0) <= 1,
            seconds_from_created: Math.max(
              0,
              (DateTime.toEpochMillis(updated.updatedAt) - DateTime.toEpochMillis(row.createdAt)) / 1000
            )
          }, { ...fact, set, setOnce: { first_agent_at: DateTime.formatIso(updated.updatedAt) } })
        } else if (locked) {
          yield* analytics.capture(userId, { _tag: "agent_lock_failed", reason: updated.status }, fact)
        }
        if (lifecycle !== undefined) {
          yield* analytics.capture(userId, {
            _tag: `agent_${lifecycle}` as "agent_paused",
            template,
            by: lifecycle === "expired" ? "expiry" : "you",
            changed_policies: []
          }, { ...fact, set })
        }
      })

      // The event a move from `row` to `updated` tells, if any: a pause or resume, a lock, change, renewal or
      // removal landing, or the session's end.
      const factOf = (row: AgentRow, updated: AgentRow, options: SaveOptions): DomainEvent | undefined => {
        const agentId = row.id as AgentId
        if (updated.paused !== row.paused) {
          return updated.paused ?
            { _tag: "AgentPaused", agentId, by: options.by ?? "owner" } :
            { _tag: "AgentResumed", agentId }
        }
        if (updated.status === row.status) return undefined
        if (updated.status === "expired") return { _tag: "AgentExpired", agentId }
        const { landed } = options
        if (landed === undefined) return undefined
        if (updated.status === "removed") return { _tag: "AgentRevoked", agentId, userOpHash: landed.userOpHash }
        if (updated.status !== "active") return undefined
        const lockedUntil = landed.session.validUntil!
        if (landed.replaced === undefined) {
          return {
            _tag: "AgentLocked",
            agentId,
            userOpHash: landed.userOpHash,
            scope: scopeOf(landed.session.spec.policies),
            lockedUntil
          }
        }
        // A renewal moves the session's end; a change of policies keeps it.
        return !DateTime.Equivalence(landed.replaced.validUntil!, landed.session.validUntil!) ?
          { _tag: "AgentRenewed", agentId, userOpHash: landed.userOpHash, lockedUntil } :
          {
            _tag: "AgentChanged",
            agentId,
            userOpHash: landed.userOpHash,
            looser: compareSpecs(landed.replaced.spec, landed.session.spec).overall === "looser"
          }
      }

      const ACTIONS: Partial<Record<DomainEvent["_tag"], string>> = {
        AgentPaused: "agent.pause",
        AgentResumed: "agent.resume",
        AgentLocked: "agent.lock",
        AgentChanged: "agent.change",
        AgentRenewed: "agent.renew",
        AgentRevoked: "agent.revoke",
        AgentExpired: "agent.expire"
      }

      const save = Effect.fn("AgentStore.save")(function*(
        row: AgentRow,
        changes: Partial<AgentRow>,
        options: SaveOptions = {}
      ) {
        const now = yield* DateTime.now
        const userId = row.userId as UserId

        // The change, what it does to the agent's automations (removed with it, or paused when it ends: a renewal
        // leaves them for you to resume), its audit entry and its event, in one transaction.
        const saved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [updated] = yield* tx.update(agents).set({ ...changes, updatedAt: now })
              .where(and(
                eq(agents.id, row.id),
                options.ifUnchanged === true ?
                  and(
                    eq(agents.status, row.status),
                    row.pendingSessionId === null ?
                      isNull(agents.pendingSessionId) :
                      eq(agents.pendingSessionId, row.pendingSessionId),
                    row.currentSessionId === null ?
                      isNull(agents.currentSessionId) :
                      eq(agents.currentSessionId, row.currentSessionId)
                  ) :
                  undefined
              )).returning()
            if (updated === undefined) return undefined
            if (changes.status !== row.status && (changes.status === "removed" || changes.status === "expired")) {
              yield* tx.update(automations)
                .set({ status: changes.status === "removed" ? "deleted" : "paused", nextRunAt: null, updatedAt: now })
                .where(and(
                  eq(automations.agentId, row.id),
                  inArray(automations.status, changes.status === "removed" ? ["active", "paused"] : ["active"])
                ))
            }

            const fact = factOf(row, updated!, options)
            if (fact !== undefined) {
              const byBluechip = fact._tag === "AgentExpired" || (fact._tag === "AgentPaused" && fact.by === "system")
              yield* audit.record(tx, {
                userId,
                actor: byBluechip ? "system" : "user",
                via: byBluechip ? "schedule" : "web",
                action: ACTIONS[fact._tag]!,
                target: { type: "agent", id: row.id },
                outcome: "allowed",
                summary: `${updated!.name}: ${ACTIONS[fact._tag]!.slice("agent.".length)}`
              })
              yield* events.append(tx, fact, { userId, account: null })
            }
            return { agent: yield* agentOf(updated!), updated: updated!, fact }
          })
        ).pipe(Effect.orDie)
        if (saved === undefined) {
          const [current] = yield* db.select().from(agents).where(eq(agents.id, row.id)).pipe(Effect.orDie)
          return yield* agentOf(current!)
        }
        const { agent, fact, updated } = saved
        if (fact !== undefined) yield* events.wake

        const change = fact?._tag === "AgentPaused" ? "paused" : fact?._tag === "AgentRenewed" ? "renewed" : undefined
        yield* measure(row, updated, change, options.landed)
        yield* live.publish(
          LiveEvent.cases.AgentChanged.make(change === undefined ? { agent } : { agent, change }),
          userId
        )
        return agent
      })

      return AgentStore.of({
        create,
        owned,
        get,
        tradingState,
        list,
        running,
        pastEnd,
        inFlight,
        toAgent: agentOf,
        save
      })
    })
  )
}
