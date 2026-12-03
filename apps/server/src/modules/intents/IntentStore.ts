import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { usdBucket } from "@bluechip/domain/analytics/Buckets"
import type { TradeSource } from "@bluechip/domain/analytics/Properties"
import type { Via } from "@bluechip/domain/audit/Audit"
import { Conflict, NotFound } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { AgentId, IntentId, TradeId, UserId } from "@bluechip/domain/Ids"
import {
  Decision,
  Intent,
  type IntentEvent,
  type IntentSource,
  type IntentStatus,
  isEnded,
  type Leg,
  transition
} from "@bluechip/domain/intents/Intent"
import { refusalKind } from "@bluechip/domain/intents/RefusalKind"
import { journalOfIntent } from "@bluechip/domain/journal/Journal"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type RoutePlan, SentRoute } from "@bluechip/domain/trading/Route"
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import {
  ApprovalsRequested,
  ApprovalsResolved,
  ApprovalsTimeToResolve,
  count,
  IntentsCreated,
  IntentsDecided,
  IntentsDuration,
  IntentsEnded,
  record,
  secondsSince,
  sourceOf
} from "../../platform/telemetry/Metrics.ts"
import { agents } from "../agents/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { AgentJournal } from "../journal/AgentJournal.ts"
import type { PlannedRoute } from "../routing/RoutePlanner.ts"
import { userOperations } from "../sending/tables.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { intentRoutes, intents } from "./tables.ts"

export type IntentRow = typeof intents.$inferSelect

// A decision in analytics' words, and why: the refusing policy, the wait's reason or the plan's entitlement (never a
// switch's reason, which an admin wrote).
const decisionFacts = (decision: Decision) => {
  switch (decision._tag) {
    case "Passes":
      return {
        decision: "passes",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: null,
        entitlement: null
      } as const
    case "OverLargestTrade":
      return {
        decision: "over_largest_trade",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: null,
        entitlement: null
      } as const
    case "Ask":
      return {
        decision: "asks_you",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: null,
        entitlement: null
      } as const
    case "Refused":
      return {
        decision: "refused",
        policy: decision.policy,
        refusal_kind: refusalKind(decision.policy, decision.error),
        error: decision.error,
        wait_reason: null,
        entitlement: null
      } as const
    case "Wait":
      return {
        decision: "waits",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: decision.reason,
        entitlement: null
      } as const
    case "Limited":
      return {
        decision: "limited",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: null,
        entitlement: decision.key
      } as const
    case "Switched":
      return {
        decision: "switched",
        policy: null,
        refusal_kind: null,
        error: null,
        wait_reason: null,
        entitlement: null
      } as const
  }
}

/** The ids and kind of an intent, as its spans carry them. */
export const spanAttributesOf = (row: IntentRow) => ({
  "intent.id": row.id,
  "intent.source": row.source,
  "intent.executor": row.executor,
  "user.id": row.userId,
  ...(row.agentId === null ? {} : { "agent.id": row.agentId }),
  ...(row.batchId === null ? {} : { "batch.id": row.batchId })
})

/** A trade someone asked for: yours (`agentId` null) or one of your agents'. */
export type IntentInput = {
  readonly requestId: string
  readonly agentId: AgentId | null
  readonly leg: Leg
  readonly reason?: string | undefined
  readonly source?: IntentSource | undefined
  readonly sourceId?: string | undefined
  /** What makes it one intent, instead of the request id: an automation's window and leg. */
  readonly dedupeKey?: string | undefined
  /** Waits for your approval whatever the agent's policies allow (an automation that asks you first). */
  readonly ask?: boolean | undefined
  /** One of several trades planned together, and the operation of the plan it goes out in. */
  readonly batch?: { readonly id: string; readonly wave: number } | undefined
  /** A sale that protects what's held (a stop-loss, a floor): never counted against the day's agent trades. */
  readonly protective?: boolean | undefined
}

/** An intent as the API returns it. */
export const toIntent = (row: IntentRow): Intent =>
  new Intent({
    id: row.id as IntentId,
    agentId: row.agentId as AgentId | null,
    source: row.source,
    executor: row.executor,
    leg: row.leg,
    reason: row.reason,
    lane: row.lane,
    route: row.route,
    status: row.status,
    decision: row.decision,
    batch: row.batchId === null || row.wave === null ? null : { id: row.batchId, wave: row.wave },
    tradeId: row.tradeId as TradeId | null,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  })

// Where you moved it from, for the audit trail.
const viaOf = (source: IntentSource): Via =>
  source === "channel" ? "telegram" : source === "assistant" ? "assistant" : source === "mcp" ? "api" : "web"

// The event-log event a step of an intent writes; sending and filling are written where their facts are known.
const factOf = (row: IntentRow, event: IntentEvent): DomainEvent | undefined => {
  const intentId = row.id as IntentId
  switch (event._tag) {
    case "Decided":
      return { _tag: "IntentDecided", intentId, decision: event.decision }
    case "Failed":
      return { _tag: "IntentFailed", intentId, reason: row.decision?._tag ?? "failed" }
    case "Declined":
      return { _tag: "IntentEnded", intentId, how: "declined" }
    case "Expired":
      return { _tag: "IntentEnded", intentId, how: "expired" }
    case "Cancelled":
      return { _tag: "IntentEnded", intentId, how: "cancelled" }
    default:
      return undefined
  }
}

// How long a waiting agent trade keeps trying.
const OPEN_HOURS = 6

const OPEN: ReadonlyArray<IntentStatus> = ["proposed", "waiting", "needsApproval", "awaitingSignature"]

/**
 * The intents table: intents are created once per request id, read by their owner, and moved on only through
 * `advance`, which tells the owner (`IntentChanged`) and records each step in the audit trail.
 */
export class IntentStore extends Context.Service<IntentStore, {
  /** The intent with this id. */
  readonly find: (id: string) => Effect.Effect<IntentRow | undefined>
  /** The owner's intent with this id. */
  readonly owned: (owner: Owner, id: string) => Effect.Effect<IntentRow, NotFound>
  /** The intent a trade carried out. */
  readonly byTrade: (tradeId: string) => Effect.Effect<IntentRow | undefined>
  /** The intent under this request id, or a new one (`created`). */
  readonly insert: (
    owner: Owner,
    input: IntentInput
  ) => Effect.Effect<{ readonly row: IntentRow; readonly created: boolean }>
  /** The intents of a user's plan of several trades, operation by operation, in the plan's order. */
  readonly batch: (userId: string, batchId: string) => Effect.Effect<ReadonlyArray<IntentRow>>
  readonly remove: (id: IntentRow["id"]) => Effect.Effect<void>
  /** The owner's intents, newest first, a page at a time. */
  readonly list: (owner: Owner, query: {
    readonly agentId?: AgentId | undefined
    readonly status?: IntentStatus | undefined
    readonly source?: IntentSource | undefined
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<{ readonly items: ReadonlyArray<Intent>; readonly nextPageToken: string | null }>
  /**
   * Trades waiting for you: an agent's over its largest trade, one an automation asks you about, or one you approved
   * and that waits for your signature.
   */
  readonly approvals: (owner: Owner) => Effect.Effect<ReadonlyArray<Intent>>
  /**
   * Moves an intent on by `event` (and saves `changes` with it), from the status `row` was read in. Fails with
   * `Conflict`: `intentClosed` when that status doesn't take `event`, so a repeated step (after a restart, or a double
   * click) changes nothing; `intentChanged` when the intent moved since it was read, so of two moves racing from one
   * status (a decline landing during a send) only the first counts.
   */
  readonly advance: (
    row: IntentRow,
    event: IntentEvent,
    changes?: Partial<IntentRow>
  ) => Effect.Effect<IntentRow, Conflict>
  /** Cancels an agent's intents that haven't been sent: it was paused or removed, or its policies changed. */
  readonly cancelAgentIntents: (agentId: string) => Effect.Effect<void>
  /**
   * Expires approvals, signatures and waiting trades left open past their time: everyone's (the cron), or one user's.
   */
  readonly expire: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<void>
  /** Records the route the intent goes with: its plan and every candidate, once per plan (a retry plans again). */
  readonly routed: (row: IntentRow, planned: PlannedRoute) => Effect.Effect<void>
  /** The intent's latest plan, if it has been planned. */
  readonly plan: (owner: Owner, id: string) => Effect.Effect<RoutePlan, NotFound>
  /** The intent's latest plan, with what its gas cost and who paid once its operation is in a block. */
  readonly sent: (owner: Owner, id: string) => Effect.Effect<SentRoute, NotFound>
}>()("@bluechip/server/IntentStore") {
  static readonly layer = Layer.effect(
    IntentStore,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const live = yield* LiveEvents
      const audit = yield* AuditLog
      const journal = yield* AgentJournal
      const analytics = yield* Analytics
      const { stocks } = yield* ChainDeployment
      const nameOf = (symbol: StockSymbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol

      const find = Effect.fn("IntentStore.find")(function*(id: string) {
        const [row] = yield* db.select().from(intents).where(eq(intents.id, id as `intent_${string}`)).pipe(
          Effect.orDie
        )
        return row
      })

      const owned = Effect.fn("IntentStore.owned")(function*(owner: Owner, id: string) {
        const [row] = yield* db.select().from(intents)
          .where(and(eq(intents.id, id as `intent_${string}`), eq(intents.userId, owner.id as `user_${string}`)))
          .pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "intent", id })
        return row
      })

      const byTrade = Effect.fn("IntentStore.byTrade")(function*(tradeId: string) {
        const [row] = yield* db.select().from(intents).where(eq(intents.tradeId, tradeId as `trade_${string}`))
          .pipe(Effect.orDie)
        return row
      })

      const insert = Effect.fn("IntentStore.insert")(function*(owner: Owner, input: IntentInput) {
        const now = yield* DateTime.now
        const dedupeKey = input.dedupeKey ?? `request:${input.requestId}`
        const ask = input.ask ?? false
        const [agent] = input.agentId === null ? [] : yield* db.select({ lane: agents.lane }).from(agents)
          .where(eq(agents.id, input.agentId as `agent_${string}`)).pipe(Effect.orDie)
        const created = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.insert(intents).values({
              id: typeid("intent").toString() as `intent_${string}`,
              userId: owner.id as `user_${string}`,
              agentId: input.agentId as `agent_${string}` | null,
              source: input.source ?? "owner",
              sourceId: input.sourceId ?? null,
              executor: input.agentId === null ? "owner" : "agent",
              ask,
              dedupeKey,
              leg: input.leg,
              batchId: input.batch?.id ?? null,
              wave: input.batch?.wave ?? null,
              lane: agent?.lane ?? null,
              reason: input.reason ?? (input.agentId === null ? "You traded." : "You asked this agent to trade."),
              status: "proposed",
              expiresAt: input.agentId === null && !ask ? null : DateTime.add(now, { hours: OPEN_HOURS }),
              createdAt: now,
              updatedAt: now
            }).onConflictDoNothing().returning()
            if (row === undefined) return undefined
            yield* events.append(tx, {
              _tag: "IntentCreated",
              intentId: row.id as IntentId,
              agentId: row.agentId as AgentId | null,
              source: row.source,
              leg: row.leg
            }, { userId: row.userId as UserId, account: null })
            return row
          })
        ).pipe(Effect.orDie)
        if (created !== undefined) {
          yield* events.wake
          yield* Effect.annotateCurrentSpan(spanAttributesOf(created))
          yield* count(IntentsCreated, {
            source: sourceOf(created.source, created.executor),
            executor: created.executor,
            batched: String(created.batchId !== null)
          })
          yield* analytics.capture(created.userId as UserId, {
            _tag: "intent_created",
            source: sourceOf(created.source, created.executor) as TradeSource,
            executor: created.executor,
            agent_id: created.agentId,
            automation_id: created.source === "automation" ? created.sourceId : null,
            batched: created.batchId !== null,
            legs: 1
          }, { id: created.id, at: created.createdAt })
          return { row: created, created: true }
        }

        const [existing] = yield* db.select().from(intents).where(and(
          eq(intents.userId, owner.id as `user_${string}`),
          eq(intents.dedupeKey, dedupeKey)
        )).pipe(Effect.orDie)
        return { row: existing!, created: false }
      })

      const batch = Effect.fn("IntentStore.batch")(function*(userId: string, batchId: string) {
        return yield* db.select().from(intents)
          .where(and(eq(intents.userId, userId as `user_${string}`), eq(intents.batchId, batchId)))
          .orderBy(asc(intents.wave), asc(intents.createdAt), asc(intents.id)).pipe(Effect.orDie)
      })

      const remove = (id: IntentRow["id"]) => db.delete(intents).where(eq(intents.id, id)).pipe(Effect.ignore)

      const list = Effect.fn("IntentStore.list")(function*(owner: Owner, query: {
        readonly agentId?: AgentId | undefined
        readonly status?: IntentStatus | undefined
        readonly source?: IntentSource | undefined
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const size = query.pageSize ?? 25
        const rows = yield* db.select().from(intents).where(and(
          eq(intents.userId, owner.id as `user_${string}`),
          query.agentId === undefined ? undefined : eq(intents.agentId, query.agentId as `agent_${string}`),
          query.status === undefined ? undefined : eq(intents.status, query.status),
          query.source === undefined ? undefined : eq(intents.source, query.source),
          query.pageToken === undefined ? undefined : lt(intents.id, query.pageToken as `intent_${string}`)
        )).orderBy(desc(intents.id)).limit(size + 1).pipe(Effect.orDie)

        const items = rows.slice(0, size).map(toIntent)
        return { items, nextPageToken: rows.length > size ? items.at(-1)!.id as string : null }
      })

      const approvals = Effect.fn("IntentStore.approvals")(function*(owner: Owner) {
        const rows = yield* db.select().from(intents).where(and(
          eq(intents.userId, owner.id as `user_${string}`),
          or(isNotNull(intents.agentId), eq(intents.source, "automation")),
          inArray(intents.status, ["needsApproval", "awaitingSignature"])
        )).orderBy(desc(intents.id)).pipe(Effect.orDie)
        return rows.map(toIntent)
      })

      // The intents' metrics and analytics events for a move from `from` to `row.status`, once it committed.
      const measure = Effect.fnUntraced(function*(row: IntentRow, from: IntentStatus, decided: boolean) {
        const source = sourceOf(row.source, row.executor)
        yield* tell(row, from, decided)
        const approval = row.agentId !== null || row.source === "automation"
        const decision = row.decision

        if (decided && decision !== null) {
          const facts = decisionFacts(decision)
          yield* count(IntentsDecided, {
            decision: facts.decision,
            reason: facts.refusal_kind ?? facts.wait_reason ?? facts.entitlement ?? "none",
            source
          })
        }
        if (row.status === "needsApproval" && decision !== null) {
          yield* count(ApprovalsRequested, { reason: decision._tag })
        }
        const resolved = row.status === "sending" && from === "awaitingSignature" ? "approved" : row.status
        if (
          approval && (from === "needsApproval" || from === "awaitingSignature") &&
          (resolved === "approved" || resolved === "declined" || resolved === "expired")
        ) {
          yield* count(ApprovalsResolved, { outcome: resolved, surface: "app" })
          yield* record(ApprovalsTimeToResolve, yield* secondsSince(row.createdAt), { outcome: resolved })
        }
        if (isEnded(row.status)) {
          const ended = { outcome: row.status, source, executor: row.executor }
          yield* count(IntentsEnded, ended)
          yield* record(IntentsDuration, yield* secondsSince(row.createdAt), ended)
        }
      })

      // The analytics events of a move: what was decided, an approval asked for or resolved, how the intent ended.
      const tell = Effect.fnUntraced(function*(row: IntentRow, from: IntentStatus, decided: boolean) {
        const userId = row.userId as UserId
        const source = sourceOf(row.source, row.executor) as TradeSource
        const at = row.updatedAt
        const fact = { id: `${row.id}:${row.status}`, at }
        const decision = row.decision
        const secondsOpen = Math.max(0, (DateTime.toEpochMillis(at) - DateTime.toEpochMillis(row.createdAt)) / 1000)

        if (decided && decision !== null) {
          yield* analytics.capture(userId, { _tag: "intent_decided", ...decisionFacts(decision) }, {
            id: `${row.id}:decided:${DateTime.formatIso(at)}`,
            at
          })
        }
        if (row.status === "needsApproval" && decision !== null) {
          // A sale's dollars are known only once quoted: it counts in the smallest range.
          const dollars = "usdc" in row.leg.amount ? Number(row.leg.amount.usdc) / 1e6 : 0
          yield* analytics.capture(userId, {
            _tag: "approval_requested",
            reason: decision._tag,
            usd_bucket: usdBucket(dollars),
            source
          }, fact)
        }
        const approval = row.agentId !== null || row.source === "automation"
        if (approval && (from === "needsApproval" || from === "awaitingSignature")) {
          if (row.status === "sending" && from === "awaitingSignature") {
            yield* analytics.capture(userId, {
              _tag: "approval_signed",
              seconds_to_resolve: secondsOpen,
              surface: "web"
            }, fact)
          } else if (row.status === "declined") {
            yield* analytics.capture(userId, {
              _tag: "approval_declined",
              seconds_to_resolve: secondsOpen,
              surface: "web"
            }, fact)
          } else if (row.status === "expired") {
            yield* analytics.capture(userId, { _tag: "approval_expired", seconds_to_resolve: secondsOpen }, fact)
          }
        }
        if (isEnded(row.status)) {
          yield* analytics.capture(userId, {
            _tag: "intent_ended",
            outcome: row.status as "filled" | "blocked" | "declined" | "expired" | "failed" | "cancelled",
            source,
            executor: row.executor,
            seconds: secondsOpen
          }, fact)
        }
      })

      const advance = Effect.fn("IntentStore.advance")(
        function*(row: IntentRow, event: IntentEvent, changes: Partial<IntentRow> = {}) {
          yield* Effect.annotateCurrentSpan({ ...spanAttributesOf(row), "intent.event": event._tag })
          const next = transition(row.status, event)
          if (Result.isFailure(next)) return yield* new Conflict({ reason: "intentClosed" })

          // Set only from the status it was read in: of two moves from one status (a decline and a send), the second
          // finds the status changed and loses.
          const decision = event._tag === "Decided" ? { decision: event.decision } : {}
          const now = yield* DateTime.now
          // The change, its event (notifications are made from it) and its audit entry, in one transaction.
          // Who moved it: you sign, decline and cancel (pausing or removing an agent cancels its intents); the agent's
          // key sends; the rest is bluechip deciding and following.
          const byOwner = event._tag === "Signed" || event._tag === "Declined" || event._tag === "Cancelled"
          const byAgent = event._tag === "Accepted" && row.executor === "agent"
          const updated = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const [updated] = yield* tx.update(intents)
                .set({ ...changes, ...decision, status: next.success, updatedAt: now })
                .where(and(eq(intents.id, row.id), eq(intents.status, row.status))).returning()
              if (updated === undefined) return undefined
              const fact = factOf(updated, event)
              if (fact !== undefined) {
                yield* events.append(tx, fact, { userId: row.userId as UserId, account: null })
              }
              yield* audit.record(tx, {
                userId: row.userId as UserId,
                actor: byOwner ? "user" : byAgent ? "agent" : "system",
                actorId: byAgent ? row.agentId : null,
                via: byOwner ? viaOf(row.source) : "schedule",
                action: `intent.${next.success}`,
                target: { type: "intent", id: row.id },
                outcome: next.success === "blocked" ? "refused" : next.success === "failed" ? "failed" : "allowed",
                summary: `${row.leg.side === "switch" ? "Switch" : row.leg.side === "buy" ? "Buy" : "Sale"} of ${
                  nameOf(row.leg.symbol)
                }: ${next.success}`,
                changes: event._tag === "Decided"
                  ? { decision: Schema.encodeSync(Schema.toCodecJson(Decision))(event.decision) }
                  : null
              })
              return updated
            })
          ).pipe(Effect.orDie)
          if (updated === undefined) return yield* new Conflict({ reason: "intentChanged" })
          yield* measure(updated, row.status, event._tag === "Decided")

          // The agent's journal next, so whoever hears of the change can read it there.
          const intent = toIntent(updated)
          const entry = intent.agentId === null ? undefined : journalOfIntent(intent, nameOf)
          if (entry !== undefined) {
            yield* journal.write({
              userId: row.userId as UserId,
              agentId: intent.agentId!,
              kind: "intent",
              entry,
              refs: { intentId: intent.id }
            })
          }
          yield* live.publish(LiveEvent.cases.IntentChanged.make({ intent }), row.userId as UserId)
          yield* events.wake
          return updated
        }
      )

      const cancelAgentIntents = Effect.fn("IntentStore.cancelAgentIntents")(function*(agentId: string) {
        const open = yield* db.select().from(intents)
          .where(and(eq(intents.agentId, agentId as `agent_${string}`), inArray(intents.status, OPEN)))
          .pipe(Effect.orDie)
        for (const row of open) yield* advance(row, { _tag: "Cancelled" }).pipe(Effect.ignore)
      })

      const expire = Effect.fn("IntentStore.expire")(function*(options: { readonly userId?: UserId | undefined } = {}) {
        const now = yield* DateTime.now
        const stale = yield* db.select().from(intents).where(and(
          inArray(intents.status, ["needsApproval", "awaitingSignature", "waiting"]),
          lt(intents.expiresAt, now),
          options.userId === undefined ? undefined : eq(intents.userId, options.userId as `user_${string}`)
        )).pipe(Effect.orDie)
        for (const row of stale) yield* advance(row, { _tag: "Expired" }).pipe(Effect.ignore)

        // Your own trade claimed for sending, then never sent (the server stopped in between): nothing was traded.
        const unsent = yield* db.select().from(intents).where(and(
          eq(intents.status, "sending"),
          eq(intents.executor, "owner"),
          isNull(intents.userOpHash),
          lt(intents.expiresAt, DateTime.subtract(now, { hours: 1 })),
          options.userId === undefined ? undefined : eq(intents.userId, options.userId as `user_${string}`)
        )).pipe(Effect.orDie)
        for (const row of unsent) yield* advance(row, { _tag: "Failed" }).pipe(Effect.ignore)
      })

      const routed = Effect.fn("IntentStore.routed")(function*(row: IntentRow, planned: PlannedRoute) {
        const now = yield* DateTime.now
        const { route } = planned.plan
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.insert(intentRoutes).values({
              intentId: row.id,
              plan: planned.plan,
              built: planned.built,
              plannedAt: now
            })
              .onConflictDoUpdate({
                target: intentRoutes.intentId,
                set: { plan: planned.plan, built: planned.built, plannedAt: now }
              })
            yield* tx.update(intents).set({ route, updatedAt: now }).where(eq(intents.id, row.id))
            yield* events.append(tx, {
              _tag: "IntentRouted",
              intentId: row.id as IntentId,
              choice: planned.plan.choice,
              venues: route.legs.map((leg) => leg.venue),
              quotedOut: route.quotedOut
            }, { userId: row.userId as UserId, account: null })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
      })

      const plan = Effect.fn("IntentStore.plan")(function*(owner: Owner, id: string) {
        const row = yield* owned(owner, id)
        const [planned] = yield* db.select({ plan: intentRoutes.plan }).from(intentRoutes)
          .where(eq(intentRoutes.intentId, row.id)).pipe(Effect.orDie)
        if (planned === undefined) return yield* new NotFound({ resource: "route", id })
        return planned.plan
      })

      const sent = Effect.fn("IntentStore.sent")(function*(owner: Owner, id: string) {
        const row = yield* owned(owner, id)
        const planned = yield* plan(owner, id)
        if (row.userOpHash === null) return new SentRoute({ plan: planned, gas: null })

        // Its receipt's cost and payer are written on the operation's row when it lands in a block.
        const [paid] = yield* db.select({ usd: userOperations.costUsd, payer: userOperations.payer })
          .from(userOperations)
          .where(eq(userOperations.hash, row.userOpHash)).pipe(Effect.orDie)
        const gas = paid === undefined || paid.usd === null ? null : { usd: paid.usd, payer: paid.payer }
        return new SentRoute({ plan: planned, gas })
      })

      return IntentStore.of({
        routed,
        plan,
        sent,
        find,
        owned,
        byTrade,
        insert,
        batch,
        remove,
        list,
        approvals,
        advance,
        cancelAgentIntents,
        expire
      })
    })
  )
}
