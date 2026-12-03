import type { JudgmentAnswer, JudgmentPreset } from "@bluechip/domain/automations/conditions/Judgment"
import type { ConditionRecord, RunOutcome, RunSkip, TriggerData } from "@bluechip/domain/automations/Run"
import { AutomationRun, Judgment, runResultOf } from "@bluechip/domain/automations/Run"
import { LiveEvent } from "@bluechip/domain/Events"
import type { SkipReason } from "@bluechip/domain/events/Automations"
import {
  type AgentId,
  type AutomationId,
  type AutomationRunId,
  IntentId,
  type JudgmentId,
  type NewsItemId,
  type UserId
} from "@bluechip/domain/Ids"
import { journalOfJudgment, journalOfRun } from "@bluechip/domain/journal/Journal"
import { and, desc, eq, inArray } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { intents } from "../intents/tables.ts"
import { AgentJournal } from "../journal/AgentJournal.ts"
import { automationRuns, automations, judgments } from "./tables.ts"

type RunRow = typeof automationRuns.$inferSelect

/** How a run ended. */
export interface RunResult {
  readonly outcome: RunOutcome
  readonly reason: string
  readonly conditions: ReadonlyArray<ConditionRecord>
  readonly intentIds: ReadonlyArray<string>
  readonly skip?: RunSkip | undefined
}

// The event's word for a skip: a run skipped without one was stopped by a condition, or had nothing to trade.
const SKIP_REASONS: Record<RunSkip["_tag"], SkipReason> = {
  Limited: "limit",
  Switched: "switch",
  AgentPaused: "agentPaused"
}

type ProposedTrade = Pick<typeof intents.$inferSelect, "sourceId" | "status" | "decision">

// `trades` are the intents it proposed, as they stand now.
const toRun = (row: RunRow, trades: ReadonlyArray<ProposedTrade>): AutomationRun => {
  // A run still going reads as proposed: its intents are on their way.
  const outcome = row.outcome === "running" ? "proposed" : row.outcome
  const { blockedBy, result } = runResultOf(outcome, trades.filter((trade) => trade.sourceId === row.id))
  return new AutomationRun({
    id: row.id as AutomationRunId,
    automationId: row.automationId as AutomationId,
    windowKey: row.windowKey,
    firedAt: row.firedAt,
    trigger: row.triggerData,
    conditions: row.conditions,
    outcome,
    reason: row.reason,
    intentIds: row.intentIds.map((id) => IntentId.make(id)),
    result,
    blockedBy,
    skip: row.skip
  })
}

const toJudgment = (row: typeof judgments.$inferSelect): Judgment =>
  new Judgment({
    id: row.id as JudgmentId,
    runId: row.runId as AutomationRunId,
    preset: row.preset,
    inputs: { newsItemId: row.newsItemId as NewsItemId | null, headline: row.headline },
    model: row.model,
    answer: row.answer,
    at: row.at
  })

// The runs an automation's detail shows.
const LATEST_RUNS = 20

/**
 * Each fire of an automation, once per window: started when its trigger fires (`start` returns the run already made
 * for that window), then ended with its conditions' results, its outcome and the intents it proposed; and the
 * judgments a model answered on the way. An agent's runs and judgments go into its journal.
 */
export class AutomationRuns extends Context.Service<AutomationRuns, {
  /** The run for this window, made now (`created`) or earlier. */
  readonly start: (input: {
    readonly automationId: string
    readonly userId: string
    readonly windowKey: string
    readonly trigger: TriggerData
  }) => Effect.Effect<{ readonly row: RunRow; readonly created: boolean }>
  readonly get: (id: string) => Effect.Effect<RunRow | undefined>
  /** The run with this id as its owner reads it, with its automation's name. */
  readonly run: (
    id: string
  ) => Effect.Effect<{ readonly run: AutomationRun; readonly automationName: string } | undefined>
  /**
   * Ends a run with its event (`AutomationRan`, or `AutomationSkipped` with why: `skip`, a condition without one), and
   * tells its owner.
   */
  readonly finish: (id: string, result: RunResult) => Effect.Effect<RunRow>
  /** Logs a model's answer to a judgment of a run. */
  readonly judged: (input: {
    readonly runId: string
    readonly preset: JudgmentPreset
    readonly newsItemId: string | null
    readonly headline: string
    readonly model: string
    readonly answer: JudgmentAnswer
  }) => Effect.Effect<JudgmentId>
  /** An automation's latest runs, newest first, and their judgments. */
  readonly ofAutomation: (automationId: string) => Effect.Effect<{
    readonly runs: ReadonlyArray<AutomationRun>
    readonly judgments: ReadonlyArray<Judgment>
  }>
}>()("@bluechip/server/AutomationRuns") {
  static readonly layer = Layer.effect(
    AutomationRuns,
    Effect.gen(function*() {
      const db = yield* Database
      const journal = yield* AgentJournal
      const live = yield* LiveEvents
      const events = yield* EventLog

      // The agent's automation a run belongs to, when it trades for an agent.
      const agentAutomationOf = Effect.fnUntraced(function*(runId: string) {
        const [found] = yield* db.select({
          automationId: automations.id,
          name: automations.name,
          agentId: automations.agentId,
          userId: automations.userId
        }).from(automationRuns).innerJoin(automations, eq(automations.id, automationRuns.automationId))
          .where(eq(automationRuns.id, runId as `run_${string}`)).pipe(Effect.orDie)
        return found?.agentId === null ? undefined : found
      })

      const tradesOf = (runIds: ReadonlyArray<RunRow["id"]>) =>
        runIds.length === 0 ? Effect.succeed([]) : db.select({
          sourceId: intents.sourceId,
          status: intents.status,
          decision: intents.decision
        }).from(intents).where(and(eq(intents.source, "automation"), inArray(intents.sourceId, [...runIds])))
          .pipe(Effect.orDie)

      const start = Effect.fn("AutomationRuns.start")(function*(input: {
        readonly automationId: string
        readonly userId: string
        readonly windowKey: string
        readonly trigger: TriggerData
      }) {
        const [created] = yield* db.insert(automationRuns).values({
          id: typeid("run").toString() as `run_${string}`,
          automationId: input.automationId as `automation_${string}`,
          userId: input.userId as `user_${string}`,
          windowKey: input.windowKey,
          firedAt: yield* DateTime.now,
          triggerData: input.trigger,
          conditions: [],
          outcome: "running",
          reason: "Running.",
          intentIds: []
        }).onConflictDoNothing().returning().pipe(Effect.orDie)
        if (created !== undefined) return { row: created, created: true }

        const [existing] = yield* db.select().from(automationRuns).where(and(
          eq(automationRuns.automationId, input.automationId as `automation_${string}`),
          eq(automationRuns.windowKey, input.windowKey)
        )).pipe(Effect.orDie)
        return { row: existing!, created: false }
      })

      const get = Effect.fn("AutomationRuns.get")(function*(id: string) {
        const [row] = yield* db.select().from(automationRuns).where(eq(automationRuns.id, id as `run_${string}`))
          .pipe(Effect.orDie)
        return row
      })

      const finish = Effect.fn("AutomationRuns.finish")(function*(id: string, result: RunResult) {
        // The run's end and its event (its notification is made from it), in one transaction.
        const { event, row } = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.update(automationRuns).set({
              outcome: result.outcome,
              reason: result.reason,
              conditions: result.conditions,
              intentIds: [...result.intentIds],
              skip: result.skip ?? null
            }).where(eq(automationRuns.id, id as `run_${string}`)).returning()
            const [owned] = yield* db.select({ name: automations.name }).from(automations)
              .where(eq(automations.id, row!.automationId))
            const event = LiveEvent.cases.AutomationRan.make({
              run: toRun(row!, yield* tradesOf([row!.id])),
              automationName: owned?.name ?? "An automation"
            })
            const automationId = row!.automationId as AutomationId
            const runId = row!.id as AutomationRunId
            yield* events.append(
              tx,
              result.outcome === "skipped" ?
                {
                  _tag: "AutomationSkipped",
                  automationId,
                  runId,
                  reason: result.skip === undefined ? "condition" : SKIP_REASONS[result.skip._tag]
                } :
                { _tag: "AutomationRan", automationId, runId, intents: result.intentIds as Array<IntentId> },
              { userId: row!.userId as UserId, account: null }
            )
            return { event, row }
          })
        ).pipe(Effect.orDie)
        yield* events.wake

        const automation = yield* agentAutomationOf(id)
        if (automation !== undefined) {
          yield* journal.write({
            userId: automation.userId as UserId,
            agentId: automation.agentId as AgentId,
            kind: "automation",
            entry: journalOfRun({ automationName: automation.name, outcome: result.outcome, reason: result.reason }),
            refs: { automationId: automation.automationId as AutomationId, runId: id as AutomationRunId }
          })
        }
        yield* live.publish(event, row!.userId as UserId)
        return row!
      })

      const judged = Effect.fn("AutomationRuns.judged")(function*(input: {
        readonly runId: string
        readonly preset: JudgmentPreset
        readonly newsItemId: string | null
        readonly headline: string
        readonly model: string
        readonly answer: JudgmentAnswer
      }) {
        const id = typeid("judgment").toString() as `judgment_${string}`
        yield* db.insert(judgments).values({
          id,
          runId: input.runId as `run_${string}`,
          preset: input.preset,
          newsItemId: input.newsItemId as `news_${string}` | null,
          headline: input.headline,
          model: input.model,
          answer: input.answer,
          at: yield* DateTime.now
        }).pipe(Effect.orDie)

        const automation = yield* agentAutomationOf(input.runId)
        if (automation !== undefined) {
          // The headline is the news feed's and the reason a model's about it: the assistant recalls journals, so each
          // is kept to one short line with plain quotes, quoted in the entry, never able to pass for its own text.
          const quotable = (text: string, length: number) =>
            text.replaceAll(/\s+/g, " ").replaceAll(/["“”]/g, "'").trim().slice(0, length)
          yield* journal.write({
            userId: automation.userId as UserId,
            agentId: automation.agentId as AgentId,
            kind: "judgment",
            entry: journalOfJudgment({
              automationName: automation.name,
              headline: quotable(input.headline, 200),
              answer: { ...input.answer, reason: quotable(input.answer.reason, 300) }
            }),
            refs: {
              automationId: automation.automationId as AutomationId,
              runId: input.runId as AutomationRunId,
              judgmentId: id as JudgmentId
            }
          })
        }
        return id as JudgmentId
      })

      const ofAutomation = Effect.fn("AutomationRuns.ofAutomation")(function*(automationId: string) {
        const rows = yield* db.select().from(automationRuns)
          .where(eq(automationRuns.automationId, automationId as `automation_${string}`))
          .orderBy(desc(automationRuns.id)).limit(LATEST_RUNS).pipe(Effect.orDie)
        const answered = rows.length === 0 ? [] : yield* db.select().from(judgments)
          .where(inArray(judgments.runId, rows.map((row) => row.id))).orderBy(desc(judgments.id)).pipe(Effect.orDie)
        const trades = yield* tradesOf(rows.map((row) => row.id))
        return { runs: rows.map((row) => toRun(row, trades)), judgments: answered.map(toJudgment) }
      })

      const run = Effect.fn("AutomationRuns.run")(function*(id: string) {
        const row = yield* get(id)
        if (row === undefined) return undefined
        const [owned] = yield* db.select({ name: automations.name }).from(automations)
          .where(eq(automations.id, row.automationId)).pipe(Effect.orDie)
        return { run: toRun(row, yield* tradesOf([row.id])), automationName: owned?.name ?? "An automation" }
      })

      return AutomationRuns.of({ start, get, run, finish, judged, ofAutomation })
    })
  )
}
