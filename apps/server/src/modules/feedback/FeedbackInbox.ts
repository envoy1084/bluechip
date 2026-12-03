// Feedback, from whoever tells it: a user from the app or a chat (`give`), the assistant's reportProblem tool, and
// bluechip's own reports of a tool call or a turn that failed unexpectedly (`report`). Each is stored once (a user's
// request id, a failure's hour), with what bluechip knew when it arrived: the release, the trace, the user's replay
// session. A day's worth is capped per account and source, so a loop or an injected page can't flood it. Admins and
// support read it; only admins move it on.
import type { Surface } from "@bluechip/domain/assistant/Conversation"
import { Conflict, Forbidden, InvalidRequest, NotFound } from "@bluechip/domain/Errors"
import {
  Feedback,
  type FeedbackAbout,
  type FeedbackInput,
  type FeedbackKind,
  type FeedbackSource,
  type FeedbackStatus,
  needsWords
} from "@bluechip/domain/feedback/Feedback"
import type { FeedbackId, UserId } from "@bluechip/domain/Ids"
import { and, count as countRows, desc, eq, gte, lt, type SQL } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { typeid } from "typeid-js"
import { release } from "../../config/Release.ts"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { count, FeedbackGiven } from "../../platform/telemetry/Metrics.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { feedback } from "./tables.ts"

/** The most of one source a day from one account: a person writes far fewer, a loop far more. */
const PER_DAY: Readonly<Record<FeedbackSource, number>> = { user: 50, assistant: 10, automatic: 20 }

/** A report from the assistant or bluechip itself. */
export interface Report {
  readonly source: "assistant" | "automatic"
  readonly kind: FeedbackKind
  readonly text: string
  readonly expected: string | null
  readonly about: FeedbackAbout
  readonly surface: Surface | null
  /** What bluechip knew: the model, the failure. */
  readonly context: Readonly<Record<string, string>>
  /** Makes repeats one report (bluechip's own: the failure and its hour); unique when absent. */
  readonly dedupeKey?: string | undefined
}

type Row = typeof feedback.$inferSelect

const toFeedback = (row: Row) =>
  new Feedback({
    id: row.id as FeedbackId,
    userId: row.userId as UserId,
    source: row.source,
    kind: row.kind,
    rating: row.rating,
    text: row.text,
    expected: row.expected,
    about: row.about,
    surface: row.surface,
    path: row.path,
    context: row.context,
    status: row.status,
    createdAt: row.createdAt
  })

/** Feedback from users, the assistant and bluechip itself. */
export class FeedbackInbox extends Context.Service<FeedbackInbox, {
  /**
   * A user's feedback; the same request id again answers the same feedback (`from.repeatOf` instead, where the
   * surface has its own id for what was sent: a chat's message).
   */
  readonly give: (
    userId: UserId,
    input: FeedbackInput,
    from: { readonly surface: Surface; readonly replaySession: string | null; readonly repeatOf?: string }
  ) => Effect.Effect<Feedback, InvalidRequest | Conflict>
  /** A report from the assistant or bluechip; `None` when it repeats one or the day's are used up. Never fails. */
  readonly report: (userId: UserId, report: Report) => Effect.Effect<Option.Option<Feedback>>
  /** Everyone's feedback, newest first, a page at a time. */
  readonly list: (query: {
    readonly status?: FeedbackStatus | undefined
    readonly source?: FeedbackSource | undefined
    readonly size: number
    readonly before?: string | undefined
  }) => Effect.Effect<{ readonly items: ReadonlyArray<Feedback>; readonly nextPageToken: string | null }>
  /** Moves feedback on; only an admin may. */
  readonly setStatus: (
    admin: { readonly role: "admin" | "support" },
    id: FeedbackId,
    status: FeedbackStatus
  ) => Effect.Effect<Feedback, NotFound | Forbidden>
}>()("@bluechip/server/FeedbackInbox") {
  static readonly layer = Layer.effect(
    FeedbackInbox,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const analytics = yield* Analytics

      const traceId = Effect.map(Effect.option(Effect.currentSpan), Option.map((span) => span.traceId))

      const usedToday = Effect.fnUntraced(function*(userId: UserId, source: FeedbackSource) {
        const since = DateTime.subtract(yield* DateTime.now, { days: 1 })
        const [row] = yield* db.select({ n: countRows() }).from(feedback).where(
          and(
            eq(feedback.userId, userId as `user_${string}`),
            eq(feedback.source, source),
            gte(feedback.createdAt, since)
          )
        ).pipe(Effect.orDie)
        return row?.n ?? 0
      })

      // Stores it with its event, once per dedupe key: a repeat answers `None`.
      const store = Effect.fnUntraced(function*(values: Omit<typeof feedback.$inferInsert, "id" | "createdAt">) {
        const createdAt = yield* DateTime.now
        const row = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.insert(feedback).values({
              ...values,
              id: typeid("feedback").toString() as `feedback_${string}`,
              createdAt
            }).onConflictDoNothing({ target: feedback.dedupeKey }).returning()
            if (row === undefined) return undefined
            yield* events.append(tx, {
              _tag: "FeedbackGiven",
              feedbackId: row.id as FeedbackId,
              source: row.source,
              kind: row.kind
            }, { userId: row.userId as UserId, account: null })
            return row
          })
        ).pipe(Effect.orDie)
        if (row === undefined) return Option.none()

        yield* events.wake
        yield* count(FeedbackGiven, { source: row.source, kind: row.kind })
        yield* analytics.capture(row.userId as UserId, {
          _tag: "feedback_given",
          source: row.source,
          kind: row.kind,
          rating: row.rating ?? "none"
        }, { id: row.id, at: createdAt })
        return Option.some(row)
      })

      const give = Effect.fn("FeedbackInbox.give")(function*(
        userId: UserId,
        input: FeedbackInput,
        from: { readonly surface: Surface; readonly replaySession: string | null; readonly repeatOf?: string }
      ) {
        if (input.text === null && needsWords(input)) {
          return yield* new InvalidRequest({ field: "text", problem: "missing" })
        }
        const dedupeKey = `user:${userId}:${from.repeatOf ?? input.requestId}`
        const [existing] = yield* db.select().from(feedback).where(eq(feedback.dedupeKey, dedupeKey)).pipe(
          Effect.orDie
        )
        if (existing !== undefined) return toFeedback(existing)
        if ((yield* usedToday(userId, "user")) >= PER_DAY.user) {
          return yield* new Conflict({ reason: "tooMuchFeedback" })
        }

        const trace = yield* traceId
        const stored = yield* store({
          userId: userId as `user_${string}`,
          source: "user",
          kind: input.kind,
          rating: input.rating,
          text: input.text,
          expected: null,
          about: input.about,
          surface: from.surface,
          path: input.path,
          context: {
            release,
            ...(Option.isSome(trace) ? { traceId: trace.value } : {}),
            ...(from.replaySession === null ? {} : { replaySession: from.replaySession })
          },
          status: "new",
          dedupeKey
        })
        if (Option.isSome(stored)) return toFeedback(stored.value)
        // The same request id sent twice at once: the first stored it.
        const [row] = yield* db.select().from(feedback).where(eq(feedback.dedupeKey, dedupeKey)).pipe(Effect.orDie)
        return toFeedback(row!)
      })

      const report = Effect.fn("FeedbackInbox.report")(function*(userId: UserId, report: Report) {
        if ((yield* usedToday(userId, report.source)) >= PER_DAY[report.source]) {
          yield* Effect.logWarning(`Feedback: ${report.source} reports of ${userId} are capped for today`)
          return Option.none()
        }
        const trace = yield* traceId
        const stored = yield* store({
          userId: userId as `user_${string}`,
          source: report.source,
          kind: report.kind,
          rating: null,
          text: report.text,
          expected: report.expected,
          about: report.about,
          surface: report.surface,
          path: null,
          context: { release, ...(Option.isSome(trace) ? { traceId: trace.value } : {}), ...report.context },
          status: "new",
          dedupeKey: report.dedupeKey ?? `${report.source}:${typeid("feedback").toString()}`
        })
        return Option.map(stored, toFeedback)
      })

      const list = Effect.fn("FeedbackInbox.list")(function*(query: {
        readonly status?: FeedbackStatus | undefined
        readonly source?: FeedbackSource | undefined
        readonly size: number
        readonly before?: string | undefined
      }) {
        const where: Array<SQL> = []
        if (query.status !== undefined) where.push(eq(feedback.status, query.status))
        if (query.source !== undefined) where.push(eq(feedback.source, query.source))
        // Ids are time-ordered: a page ends at its last id.
        if (query.before !== undefined) where.push(lt(feedback.id, query.before as `feedback_${string}`))
        const rows = yield* db.select().from(feedback).where(and(...where)).orderBy(desc(feedback.id))
          .limit(query.size + 1).pipe(Effect.orDie)
        const page = rows.slice(0, query.size)
        return {
          items: page.map(toFeedback),
          nextPageToken: rows.length > query.size ? page.at(-1)!.id : null
        }
      })

      const setStatus = Effect.fn("FeedbackInbox.setStatus")(function*(
        admin: { readonly role: "admin" | "support" },
        id: FeedbackId,
        status: FeedbackStatus
      ) {
        if (admin.role !== "admin") return yield* new Forbidden()
        const [row] = yield* db.update(feedback).set({ status }).where(eq(feedback.id, id as `feedback_${string}`))
          .returning().pipe(
            Effect.orDie
          )
        if (row === undefined) return yield* new NotFound({ resource: "feedback", id })
        return toFeedback(row)
      })

      return FeedbackInbox.of({ give, report, list, setStatus })
    })
  )
}
