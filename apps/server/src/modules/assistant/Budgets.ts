import { Budget, costMicros, type TokenUsage } from "@bluechip/domain/assistant/Budget"
import { and, eq, gte, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Database } from "../../platform/db/Database.ts"
import {
  count,
  LlmBudgetExhausted,
  LlmCost,
  LlmTokens,
  record as recordMetric
} from "../../platform/telemetry/Metrics.ts"
import { Analytics } from "../analytics/Analytics.ts"
import type { AiGeneration } from "../analytics/LlmEvents.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { usageBudgets } from "./tables.ts"

const micros = (dollars: number) => Math.round(dollars * 1_000_000)

/** What a model call is for. */
type ModelFeature = "chat" | "title" | "memory" | "judgment"

/**
 * What LLM analytics says of a model call beyond its tokens and cost: where it sits in a trace (the current span's
 * when unset), how long it took, why it stopped, whether it failed, and for the assistant its conversation, surface, tools and text.
 */
type ModelCall =
  & Partial<
    Pick<
      AiGeneration,
      | "$ai_trace_id"
      | "$ai_span_id"
      | "$ai_parent_id"
      | "$ai_session_id"
      | "$ai_stop_reason"
      | "$ai_is_error"
      | "$ai_error"
      | "$ai_tools"
      | "surface"
      | "agent_id"
      | "$ai_input"
      | "$ai_output_choices"
    >
  >
  & { readonly latencyMs?: number | undefined }

/**
 * Each user's assistant spend per UTC day and month, against their plan's `assistant.usdPerDay` (the day's ceiling) and
 * `assistant.usdPerMonth`: every model call is recorded, and a spent day stops the model until midnight UTC, a spent
 * month until the next month.
 */
export class Budgets extends Context.Service<Budgets, {
  readonly today: (owner: Owner) => Effect.Effect<Budget>
  /**
   * Adds a call's tokens and cost to today's spend; `feature` is what the call was for, in the models' metrics. Tells
   * LLM analytics of the call (`$ai_generation`, with `call`'s details) once it is counted.
   */
  readonly record: (
    owner: Owner,
    model: string,
    usage: TokenUsage,
    feature: ModelFeature,
    call?: ModelCall
  ) => Effect.Effect<Budget>
}>()("@bluechip/server/Budgets") {
  static readonly layer = Layer.effect(
    Budgets,
    Effect.gen(function*() {
      const db = yield* Database
      const analytics = yield* Analytics
      const entitlements = yield* Entitlements
      // The plan's day's ceiling and month's budget, in micro-dollars.
      const limitsOf = (owner: Owner) =>
        Effect.all({
          day: entitlements.limitOf(owner.id, "assistant.usdPerDay"),
          month: entitlements.limitOf(owner.id, "assistant.usdPerMonth")
        }).pipe(
          Effect.map(({ day, month }) => ({ day: micros(day), month: Number.isFinite(month) ? micros(month) : null }))
        )

      // The month's spend: its days' rows, today's included (days are `YYYY-MM-DD`, so the month's first day orders).
      const monthCostOf = (owner: Owner, day: string) =>
        db.select({ cost: sql<string>`coalesce(sum(${usageBudgets.costMicros}), 0)` }).from(usageBudgets).where(and(
          eq(usageBudgets.userId, owner.id as `user_${string}`),
          gte(usageBudgets.day, `${day.slice(0, 7)}-01`)
        )).pipe(Effect.map(([row]) => Number(row?.cost ?? 0)), Effect.orDie)

      const budgetOf = (
        day: string,
        row: typeof usageBudgets.$inferSelect | undefined,
        limits: { readonly day: number; readonly month: number | null },
        monthCostMicros: number
      ) =>
        new Budget({
          day,
          inputTokens: row?.inputTokens ?? 0,
          outputTokens: row?.outputTokens ?? 0,
          costMicros: row?.costMicros ?? 0,
          limitMicros: limits.day,
          monthCostMicros,
          monthLimitMicros: limits.month
        })

      const today = Effect.fn("Budgets.today")(function*(owner: Owner) {
        const day = DateTime.formatIsoDateUtc(yield* DateTime.now)
        const [row] = yield* db.select().from(usageBudgets).where(and(
          eq(usageBudgets.userId, owner.id as `user_${string}`),
          eq(usageBudgets.day, day)
        )).pipe(Effect.orDie)
        return budgetOf(day, row, yield* limitsOf(owner), yield* monthCostOf(owner, day))
      })

      const record = Effect.fn("Budgets.record")(function*(
        owner: Owner,
        model: string,
        usage: TokenUsage,
        feature: ModelFeature,
        call: ModelCall = {}
      ) {
        const day = DateTime.formatIsoDateUtc(yield* DateTime.now)
        const input = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
        const cost = costMicros(model, usage)
        const limits = yield* limitsOf(owner)

        const [row] = yield* db.insert(usageBudgets).values({
          userId: owner.id as `user_${string}`,
          day,
          inputTokens: input,
          outputTokens: usage.outputTokens,
          costMicros: cost
        }).onConflictDoUpdate({
          target: [usageBudgets.userId, usageBudgets.day],
          set: {
            inputTokens: sql`${usageBudgets.inputTokens} + ${input}`,
            outputTokens: sql`${usageBudgets.outputTokens} + ${usage.outputTokens}`,
            costMicros: sql`${usageBudgets.costMicros} + ${cost}`
          }
        }).returning().pipe(Effect.orDie)

        for (
          const [kind, tokens] of [
            ["input", usage.inputTokens],
            ["output", usage.outputTokens],
            ["cache_read", usage.cacheReadTokens],
            ["cache_write", usage.cacheWriteTokens]
          ] as const
        ) {
          if (tokens > 0) yield* recordMetric(LlmTokens, tokens, { model, feature, kind })
        }
        yield* recordMetric(LlmCost, cost / 1_000_000, { model, feature })
        // The call that spent the day's or the month's budget, once each.
        const monthCostMicros = yield* monthCostOf(owner, day)
        const crossed = (spent: number, limit: number) => spent >= limit && spent - cost < limit
        if (crossed(row!.costMicros, limits.day) || (limits.month !== null && crossed(monthCostMicros, limits.month))) {
          yield* count(LlmBudgetExhausted, {})
        }

        const span = yield* Effect.option(Effect.currentSpan)
        const spanId = call.$ai_span_id ?? (Option.isSome(span) ? span.value.spanId : crypto.randomUUID())
        const { $ai_input, $ai_output_choices, latencyMs, ...known } = call
        yield* analytics.capture(owner.id, {
          _tag: "$ai_generation",
          $ai_trace_id: Option.isSome(span) ? span.value.traceId : spanId,
          $ai_span_name: feature,
          $ai_model: model,
          $ai_provider: "anthropic",
          $ai_input_tokens: usage.inputTokens,
          $ai_output_tokens: usage.outputTokens,
          $ai_cache_read_input_tokens: usage.cacheReadTokens,
          $ai_cache_creation_input_tokens: usage.cacheWriteTokens,
          $ai_is_error: false,
          $ai_total_cost_usd: cost / 1_000_000,
          ...(latencyMs === undefined ? {} : { $ai_latency: latencyMs / 1000 }),
          ...known,
          $ai_span_id: spanId,
          ...(analytics.capturesText ? { $ai_input, $ai_output_choices } : {})
        }, { id: spanId })
        // The meters the usage page reads; the budgets above are what stop the assistant.
        for (const meter of ["assistant.usd", "assistant.usdMonth"] as const) {
          yield* entitlements.consume(owner.id, meter, cost / 1_000_000, { fact: spanId, limited: false })
            .pipe(Effect.orDie)
        }
        return budgetOf(day, row, limits, monthCostMicros)
      })

      return Budgets.of({ today, record })
    })
  )
}
