import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import {
  Automation,
  type AutomationDraft,
  checkAutomation,
  describeAutomation,
  runInterval,
  Trigger,
  TRIGGERS,
  triggerSymbols
} from "@bluechip/domain/automations/Automation"
import { AutomationCheck, catalogInfo, type EntryInfo } from "@bluechip/domain/automations/Catalog"
import { AutomationDetail } from "@bluechip/domain/automations/Run"
import { defaultAutomations } from "@bluechip/domain/automations/Templates"
import { EMPTY_STATE, sameState, type Step, type Watcher, type WatchState } from "@bluechip/domain/automations/Trigger"
import { nextRun } from "@bluechip/domain/automations/triggers/Schedule"
import { Conflict, InvalidAutomation, LimitReached, NotFound } from "@bluechip/domain/Errors"
import type { AgentId, AutomationId, MessageId, UserId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { complete } from "@bluechip/domain/policies/Catalog"
import { and, count as countRows, desc, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { AutomationsCreated, count } from "../../platform/telemetry/Metrics.ts"
import { users } from "../accounts/tables.ts"
import { Agents } from "../agents/Agents.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { AutomationRuns } from "./AutomationRuns.ts"
import { automations, automationState } from "./tables.ts"

export type AutomationRow = typeof automations.$inferSelect

/** Where an automation came from: you, the assistant's card (and its message), or a template with its agent. */
interface Origin {
  readonly createdBy: AutomationRow["createdBy"]
  readonly createdFrom?: MessageId | null | undefined
}

/**
 * The owner's automations: checked against the catalogs and the agent's policies before they are saved, paused,
 * resumed, edited and deleted; and, for the watchers, the automations each one serves, their remembered state, and
 * what a fire changes (its count, the next scheduled time, an end).
 */
export class Automations extends Context.Service<Automations, {
  readonly catalog: ReadonlyArray<EntryInfo>
  /** Why a draft can't be saved, and what it does in sentences; `NotFound` when its agent isn't the owner's. */
  readonly check: (owner: Owner, draft: AutomationDraft) => Effect.Effect<AutomationCheck, NotFound>
  /** The drafts the agent's template comes with, not saved. */
  readonly defaults: (owner: Owner, agentId: AgentId) => Effect.Effect<ReadonlyArray<AutomationDraft>, NotFound>
  /** Saves a draft once per request id; `InvalidAutomation` with every problem when it can't run. */
  readonly create: (
    owner: Owner,
    input: { readonly requestId: string; readonly draft: AutomationDraft } & Origin
  ) => Effect.Effect<Automation, InvalidAutomation | NotFound | Conflict | LimitReached>
  /** Pauses, resumes or edits an automation that hasn't ended; its agent stays the same. */
  readonly update: (owner: Owner, id: AutomationId, changes: {
    readonly status?: "active" | "paused" | undefined
    readonly draft?: AutomationDraft | undefined
  }) => Effect.Effect<Automation, InvalidAutomation | NotFound | Conflict | LimitReached>
  readonly remove: (owner: Owner, id: AutomationId) => Effect.Effect<void, NotFound>
  /** The owner's automations not deleted, newest first; only one agent's with `agentId`. */
  readonly list: (owner: Owner, agentId?: AgentId | undefined) => Effect.Effect<ReadonlyArray<Automation>>
  /** One automation with its latest runs and their judgments. */
  readonly detail: (owner: Owner, id: AutomationId) => Effect.Effect<AutomationDetail, NotFound>
  readonly get: (id: string) => Effect.Effect<AutomationRow | undefined>
  /** Active automations of a watcher (everyone's, or one user's), only those concerning `symbols` when given. */
  readonly watched: (
    watcher: Watcher,
    userId?: UserId | undefined,
    symbols?: ReadonlyArray<string> | undefined
  ) => Effect.Effect<ReadonlyArray<AutomationRow>>
  /**
   * Claims the active schedules due at `now` (everyone's, or one user's), each by one caller, and `start`s each before
   * moving it to its next time, in one transaction; the schedules claimed.
   */
  readonly claimDue: (
    now: DateTime.Utc,
    start: (row: AutomationRow) => Effect.Effect<void, unknown>,
    options?: { readonly userId?: UserId | undefined; readonly limit?: number | undefined }
  ) => Effect.Effect<ReadonlyArray<AutomationRow>>
  readonly state: (id: string) => Effect.Effect<WatchState>
  /**
   * Moves an automation's watch state on with `step` and returns the window to fire, if any. One step of an
   * automation at a time: two watchers seeing the same crossing at once fire it once, the second seeing the first's
   * state.
   */
  readonly advance: (id: string, step: (state: WatchState) => Step) => Effect.Effect<string | null>
  /** Moves a schedule on to its next time after `after`. */
  readonly schedule: (row: AutomationRow, after: DateTime.Utc) => Effect.Effect<void>
  /** Counts a fire at `at`, once: a fire at or before the last counted isn't counted again. The fires so far, if counted. */
  readonly fired: (id: string, at: DateTime.Utc) => Effect.Effect<number | undefined>
  /** Ends an automation: `done` after its last fire, `expired` past its expiry. */
  readonly end: (id: string, status: "done" | "expired") => Effect.Effect<void>
  readonly toAutomation: (row: AutomationRow) => Automation
}>()("@bluechip/server/Automations") {
  static readonly layer = Layer.effect(
    Automations,
    Effect.gen(function*() {
      const db = yield* Database
      const entitlements = yield* Entitlements
      const agents = yield* Agents
      const runs = yield* AutomationRuns
      const audit = yield* AuditLog
      const analytics = yield* Analytics
      const { stocks } = yield* ChainDeployment
      const nameOf = (symbol: StockSymbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol

      const toAutomation = (row: AutomationRow): Automation =>
        new Automation({
          id: row.id as AutomationId,
          name: row.name,
          agentId: row.agentId as AgentId | null,
          trigger: row.trigger,
          conditions: row.conditions,
          action: row.action,
          settings: row.settings,
          status: row.status,
          fires: row.fires,
          lastFiredAt: row.lastFiredAt,
          nextRunAt: row.nextRunAt,
          createdBy: row.createdBy,
          createdFrom: row.createdFrom as MessageId | null,
          description: describeAutomation(row, nameOf),
          createdAt: row.createdAt,
          updatedAt: row.updatedAt
        })

      // The policies the automation is checked against: the agent's in force, or the change on its way.
      const specOf = Effect.fnUntraced(function*(owner: Owner, agentId: AgentId | null) {
        if (agentId === null) return null as AgentSpec | null
        const agent = yield* agents.find(owner, agentId)
        return complete(agent.pendingSpec ?? agent.spec)
      })

      const check = Effect.fn("Automations.check")(function*(owner: Owner, draft: AutomationDraft) {
        const spec = yield* specOf(owner, draft.agentId)
        return new AutomationCheck({
          problems: checkAutomation(draft, spec),
          description: describeAutomation(draft, nameOf)
        })
      })

      const defaults = Effect.fn("Automations.defaults")(function*(owner: Owner, agentId: AgentId) {
        const agent = yield* agents.find(owner, agentId)
        return defaultAutomations(agent.template, complete(agent.pendingSpec ?? agent.spec), agent.id)
      })

      // Valid, and running no more often than the plan allows.
      const valid = Effect.fnUntraced(function*(owner: Owner, draft: AutomationDraft) {
        const { problems } = yield* check(owner, draft)
        if (problems.length > 0) return yield* new InvalidAutomation({ problems })
        yield* entitlements.checkAtLeast(owner.id, "automations.minInterval", runInterval(draft))
      })

      const owned = Effect.fnUntraced(function*(owner: Owner, id: string) {
        const [row] = yield* db.select().from(automations).where(and(
          eq(automations.id, id as `automation_${string}`),
          eq(automations.userId, owner.id as `user_${string}`),
          ne(automations.status, "deleted")
        )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "automation", id })
        return row
      })

      const nextRunOf = (draft: Pick<AutomationDraft, "trigger">, now: DateTime.Utc) =>
        draft.trigger.type === "schedule" ? nextRun(draft.trigger.config, now) : null

      const record = (row: AutomationRow, action: string) =>
        audit.record(db, {
          userId: row.userId as UserId,
          actor: "user",
          via: "web",
          action: `automation.${action}`,
          target: { type: "automation", id: row.id },
          outcome: "allowed",
          summary: `${row.name}: ${action}`
        })

      // One more active automation must stay within the plan's: checked with the owner's row locked, in the
      // transaction that makes it active, so two made at once can't both take the last place.
      const activeWithin = Effect.fnUntraced(function*(tx: Transaction, owner: Owner) {
        yield* tx.select({ id: users.id }).from(users).where(eq(users.id, owner.id as `user_${string}`)).for("update")
        const [active] = yield* tx.select({ count: countRows() }).from(automations).where(and(
          eq(automations.userId, owner.id as `user_${string}`),
          eq(automations.status, "active")
        ))
        yield* entitlements.check(owner.id, "automations.maxActive", active?.count ?? 0)
      })

      // Past the plan's automations: refused, nothing changed; anything else from the database is a defect.
      const limitedOrDie = <A, E>(effect: Effect.Effect<A, E>) =>
        effect.pipe(Effect.catch((error) => error instanceof LimitReached ? Effect.fail(error) : Effect.die(error)))

      const create = Effect.fn("Automations.create")(function*(
        owner: Owner,
        input: { readonly requestId: string; readonly draft: AutomationDraft } & Origin
      ) {
        const requestKey = `request:${input.requestId}`
        const [existing] = yield* db.select().from(automations).where(and(
          eq(automations.userId, owner.id as `user_${string}`),
          eq(automations.requestKey, requestKey)
        )).pipe(Effect.orDie)
        if (existing !== undefined) return toAutomation(existing)

        yield* valid(owner, input.draft)
        const now = yield* DateTime.now
        const { draft } = input
        const row = yield* limitedOrDie(db.transaction((tx) =>
          Effect.gen(function*() {
            yield* activeWithin(tx, owner)
            const [row] = yield* tx.insert(automations).values({
              id: typeid("automation").toString() as `automation_${string}`,
              userId: owner.id as `user_${string}`,
              agentId: draft.agentId as `agent_${string}` | null,
              requestKey,
              name: draft.name.trim(),
              trigger: draft.trigger,
              triggerSymbols: [...triggerSymbols(draft.trigger)],
              conditions: draft.conditions,
              action: draft.action,
              settings: draft.settings,
              status: "active",
              nextRunAt: nextRunOf(draft, now),
              createdBy: input.createdBy,
              createdFrom: (input.createdFrom ?? null) as `message_${string}` | null,
              createdAt: now,
              updatedAt: now
            }).onConflictDoNothing().returning()
            if (row !== undefined) {
              yield* tx.insert(automationState).values({ automationId: row.id, state: EMPTY_STATE, updatedAt: now })
            }
            return row
          })
        ))
        // Saved meanwhile by the same request.
        if (row === undefined) return yield* new Conflict({ reason: "requestIdReused" })

        yield* record(row, "created")
        yield* count(AutomationsCreated, {
          trigger: row.trigger.type,
          action: row.action.type,
          created_by: row.createdBy
        })
        const [active] = yield* db.select({ count: countRows() }).from(automations).where(and(
          eq(automations.userId, row.userId),
          ne(automations.status, "deleted")
        )).pipe(Effect.orDie)
        yield* analytics.capture(owner.id, {
          _tag: "automation_created",
          trigger: row.trigger.type,
          action: row.action.type,
          conditions: row.conditions.map((condition) => condition.type),
          created_by: row.createdBy === "assistant" ? "assistant" : "you",
          for: row.agentId === null ? "you" : "agent"
        }, { id: row.id, at: now, set: { automations_count: active?.count ?? 0 } })
        return toAutomation(row)
      })

      const update = Effect.fn("Automations.update")(function*(owner: Owner, id: AutomationId, changes: {
        readonly status?: "active" | "paused" | undefined
        readonly draft?: AutomationDraft | undefined
      }) {
        const row = yield* owned(owner, id)
        if (row.status === "done" || row.status === "expired") return yield* new Conflict({ reason: "automationEnded" })

        const now = yield* DateTime.now
        const draft = changes.draft
        if (draft !== undefined) {
          if (draft.agentId !== row.agentId) {
            return yield* new InvalidAutomation({
              problems: [{ part: "name", index: null, field: "agentId", message: "Its agent can't change." }]
            })
          }
          yield* valid(owner, draft)
        }
        const resumed = changes.status === "active" && row.status === "paused"
        const [updated] = yield* limitedOrDie(db.transaction((tx) =>
          Effect.gen(function*() {
            if (resumed) yield* activeWithin(tx, owner)
            return yield* tx.update(automations).set({
              ...(draft === undefined ? {} : {
                name: draft.name.trim(),
                trigger: draft.trigger,
                triggerSymbols: [...triggerSymbols(draft.trigger)],
                conditions: draft.conditions,
                action: draft.action,
                settings: draft.settings
              }),
              ...(changes.status === undefined ? {} : { status: changes.status }),
              // A new trigger, or a schedule resumed, starts from now: no fire for the time it was paused.
              ...(draft !== undefined || resumed ? { nextRunAt: nextRunOf(draft ?? row, now) } : {}),
              updatedAt: now
            }).where(eq(automations.id, row.id)).returning()
          })
        ))

        if (draft !== undefined && !Schema.toEquivalence(Trigger)(draft.trigger, row.trigger)) {
          yield* advance(row.id, () => ({ state: EMPTY_STATE, fire: null }))
        }
        yield* record(updated!, draft === undefined ? (changes.status === "paused" ? "paused" : "resumed") : "edited")
        if (changes.status === "paused" && row.status !== "paused") {
          yield* analytics.capture(owner.id, {
            _tag: "automation_paused",
            trigger: updated!.trigger.type,
            by: "you"
          }, { id: `${row.id}:paused:${DateTime.formatIso(now)}`, at: now })
        }
        return toAutomation(updated!)
      })

      const remove = Effect.fn("Automations.remove")(function*(owner: Owner, id: AutomationId) {
        const row = yield* owned(owner, id)
        yield* db.update(automations).set({ status: "deleted", nextRunAt: null, updatedAt: yield* DateTime.now })
          .where(eq(automations.id, row.id)).pipe(Effect.orDie)
        yield* record(row, "deleted")
        yield* analytics.capture(owner.id, { _tag: "automation_deleted", trigger: row.trigger.type, by: "you" }, {
          id: `${row.id}:deleted`
        })
      })

      const list = Effect.fn("Automations.list")(function*(owner: Owner, agentId?: AgentId | undefined) {
        const rows = yield* db.select().from(automations).where(and(
          eq(automations.userId, owner.id as `user_${string}`),
          ne(automations.status, "deleted"),
          agentId === undefined ? undefined : eq(automations.agentId, agentId as `agent_${string}`)
        )).orderBy(desc(automations.id)).pipe(Effect.orDie)
        return rows.map(toAutomation)
      })

      const detail = Effect.fn("Automations.detail")(function*(owner: Owner, id: AutomationId) {
        const row = yield* owned(owner, id)
        const { judgments, runs: latest } = yield* runs.ofAutomation(row.id)
        return new AutomationDetail({ automation: toAutomation(row), runs: latest, judgments })
      })

      const get = Effect.fn("Automations.get")(function*(id: string) {
        const [row] = yield* db.select().from(automations).where(eq(automations.id, id as `automation_${string}`))
          .pipe(Effect.orDie)
        return row
      })

      const ofUser = (userId: UserId | undefined) =>
        userId === undefined ? undefined : eq(automations.userId, userId as `user_${string}`)

      const watched = Effect.fn("Automations.watched")(function*(
        watcher: Watcher,
        userId?: UserId | undefined,
        symbols?: ReadonlyArray<string> | undefined
      ) {
        const types = TRIGGERS.filter((trigger) => trigger.watcher === watcher).map((trigger) => trigger.type)
        // Given stocks, only automations watching one of them, or none (a news trigger on topics alone).
        const concerned = symbols === undefined ? undefined : or(
          sql`${automations.triggerSymbols} && ARRAY[${
            sql.join(symbols.map((symbol) => sql`${symbol}`), sql`, `)
          }]::text[]`,
          sql`${automations.triggerSymbols} = '{}'::text[]`
        )
        return yield* db.select().from(automations).where(and(
          eq(automations.status, "active"),
          inArray(sql<string>`${automations.trigger}->>'type'`, types),
          ofUser(userId),
          concerned
        )).pipe(Effect.orDie)
      })

      // The schedules due at `now`, claimed with `SKIP LOCKED` (so runners share them, each once), each started and
      // moved to its next time in the claiming transaction: a claim that doesn't commit leaves them due, to be
      // started again (a start is idempotent by its window), never moved on without one.
      const claimDue = Effect.fn("Automations.claimDue")(function*(
        now: DateTime.Utc,
        start: (row: AutomationRow) => Effect.Effect<void, unknown>,
        options: { readonly userId?: UserId | undefined; readonly limit?: number | undefined } = {}
      ) {
        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const rows = yield* tx.select().from(automations)
              .where(and(eq(automations.status, "active"), lte(automations.nextRunAt, now), ofUser(options.userId)))
              .limit(options.limit ?? 100).for("update", { skipLocked: true })
            for (const row of rows) {
              yield* start(row)
              yield* tx.update(automations).set({ nextRunAt: nextRunOf(row, now) }).where(eq(automations.id, row.id))
            }
            return rows
          })
        ).pipe(Effect.orDie)
      })

      const state = Effect.fn("Automations.state")(function*(id: string) {
        const [row] = yield* db.select().from(automationState)
          .where(eq(automationState.automationId, id as `automation_${string}`)).pipe(Effect.orDie)
        return row?.state ?? EMPTY_STATE
      })

      const advance = Effect.fn("Automations.advance")(function*(id: string, step: (state: WatchState) => Step) {
        const automationId = id as `automation_${string}`
        const now = yield* DateTime.now

        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`automation:${id}`}))`)
            const [row] = yield* tx.select().from(automationState).where(eq(automationState.automationId, automationId))
            const state = row?.state ?? EMPTY_STATE

            const next = step(state)
            if (!sameState(next.state, state)) {
              yield* tx.insert(automationState)
                .values({ automationId, state: next.state, updatedAt: now })
                .onConflictDoUpdate({
                  target: automationState.automationId,
                  set: { state: next.state, updatedAt: now }
                })
            }
            return next.fire
          })
        ).pipe(Effect.orDie)
      })

      const schedule = Effect.fn("Automations.schedule")(function*(row: AutomationRow, after: DateTime.Utc) {
        yield* db.update(automations).set({ nextRunAt: nextRunOf(row, after) })
          .where(eq(automations.id, row.id)).pipe(Effect.orDie)
      })

      const fired = Effect.fn("Automations.fired")(function*(id: string, at: DateTime.Utc) {
        // One statement: two counts never read the same total, and a fire counted already (at or before the last)
        // isn't counted again.
        const [row] = yield* db.update(automations)
          .set({ fires: sql`${automations.fires} + 1`, lastFiredAt: at, updatedAt: at })
          .where(and(
            eq(automations.id, id as `automation_${string}`),
            or(isNull(automations.lastFiredAt), lt(automations.lastFiredAt, at))
          ))
          .returning({ fires: automations.fires }).pipe(Effect.orDie)
        return row?.fires
      })

      const end = Effect.fn("Automations.end")(function*(id: string, status: "done" | "expired") {
        yield* db.update(automations).set({ status, nextRunAt: null, updatedAt: yield* DateTime.now })
          .where(and(eq(automations.id, id as `automation_${string}`), eq(automations.status, "active")))
          .pipe(Effect.orDie)
      })

      return Automations.of({
        claimDue,
        catalog: catalogInfo(),
        check,
        defaults,
        create,
        update,
        remove,
        list,
        detail,
        get,
        watched,
        state,
        advance,
        schedule,
        fired,
        end,
        toAutomation
      })
    })
  )
}
