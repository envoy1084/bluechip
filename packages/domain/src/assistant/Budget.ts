/**
 * The assistant's daily budget per user: tokens counted and their cost in micro-dollars, so a busy day stops the model
 * instead of the bill.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"

/**
 * Tokens one model call used, as the provider reports them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface TokenUsage {
  /** Input tokens read at full price. */
  readonly inputTokens: number
  readonly outputTokens: number
  readonly cacheReadTokens: number
  readonly cacheWriteTokens: number
}

/**
 * A model's prices in micro-dollars per million tokens.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ModelPrice {
  readonly input: number
  readonly output: number
  readonly cacheRead: number
  readonly cacheWrite: number
}

/**
 * Anthropic's list prices: cache writes at 2× input (the assistant caches its conversations for an hour); cache reads
 * are Opus 5.5's $0.20, Sonnet 5.5's $0.10 and Haiku 5.5's $0.01 per million. A model missing here is charged as Opus,
 * the dearest one the assistant uses, so a new id never runs free.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-opus-5-5": { input: 4_000_000, output: 20_000_000, cacheRead: 200_000, cacheWrite: 8_000_000 },
  "claude-sonnet-5-5": { input: 2_000_000, output: 10_000_000, cacheRead: 100_000, cacheWrite: 4_000_000 },
  "claude-haiku-5-5": { input: 100_000, output: 500_000, cacheRead: 10_000, cacheWrite: 200_000 }
}

/**
 * What a call cost, in micro-dollars, rounded up so many small calls never round to nothing.
 *
 * **Example** (A thousand tokens each way on Sonnet)
 *
 * ```ts import.meta.vitest
 * import { costMicros } from "@bluechip/domain/assistant/Budget"
 *
 * costMicros("claude-sonnet-5-5", { inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 }) // => 12000
 * ```
 *
 * @stability unstable
 * @category budgets
 * @since 0.0.0
 */
export const costMicros = (model: string, usage: TokenUsage): number => {
  const price = MODEL_PRICES[model] ?? MODEL_PRICES["claude-opus-5-5"]!
  const total = usage.inputTokens * price.input +
    usage.outputTokens * price.output +
    usage.cacheReadTokens * price.cacheRead +
    usage.cacheWriteTokens * price.cacheWrite
  return Math.ceil(total / 1_000_000)
}

/**
 * What a model call cut off before the provider reported its tokens (stopped, its client gone, failing mid-answer) is
 * counted as: a token per 4 characters, rounded up, of what was sent and what had arrived. Everything sent is counted
 * at the full input price, as if nothing were cached, so a call stopped early never costs less than it might have.
 *
 * **Example** (A cut-off round)
 *
 * ```ts import.meta.vitest
 * import { estimatedUsage } from "@bluechip/domain/assistant/Budget"
 *
 * estimatedUsage({ sentCharacters: 4001, receivedCharacters: 10 })
 * // => { inputTokens: 1001, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 }
 * ```
 *
 * @stability unstable
 * @category budgets
 * @since 0.0.0
 */
export const estimatedUsage = (
  call: { readonly sentCharacters: number; readonly receivedCharacters: number }
): TokenUsage => ({
  inputTokens: Math.ceil(call.sentCharacters / 4),
  outputTokens: Math.ceil(call.receivedCharacters / 4),
  cacheReadTokens: 0,
  cacheWriteTokens: 0
})

/**
 * A user's spend today and this month (UTC), against the plan's day's ceiling and month's budget.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Budget extends Schema.Class<Budget>("@bluechip/domain/assistant/Budget/Budget")({
  /** The UTC day, `YYYY-MM-DD`. */
  day: Schema.String,
  inputTokens: Schema.Int,
  outputTokens: Schema.Int,
  costMicros: Schema.Int,
  limitMicros: Schema.Int,
  /** The month's spend so far, today's included. */
  monthCostMicros: Schema.Int,
  /** `null`: no month's budget (Free's day is its budget). */
  monthLimitMicros: Schema.NullOr(Schema.Int)
}) {}

/**
 * Which budget is spent, if any: the month's (until the next UTC month), else the day's (until the next UTC day).
 *
 * **Example** (A day spent, a month not)
 *
 * ```ts import.meta.vitest
 * import { spentFor } from "@bluechip/domain/assistant/Budget"
 *
 * spentFor({ costMicros: 1_000_000, limitMicros: 1_000_000, monthCostMicros: 4_000_000, monthLimitMicros: 10_000_000 })
 * // => "day"
 * ```
 *
 * @stability unstable
 * @category budgets
 * @since 0.0.0
 */
export const spentFor = (
  budget: Pick<Budget, "costMicros" | "limitMicros" | "monthCostMicros" | "monthLimitMicros">
): "day" | "month" | null =>
  budget.monthLimitMicros !== null && budget.monthCostMicros >= budget.monthLimitMicros ?
    "month" :
    budget.costMicros >= budget.limitMicros ?
    "day" :
    null

/**
 * Whether the day's or the month's spend has reached its limit: the model is not called again until it resets.
 *
 * @stability unstable
 * @category budgets
 * @since 0.0.0
 */
export const isSpent = (
  budget: Pick<Budget, "costMicros" | "limitMicros" | "monthCostMicros" | "monthLimitMicros">
): boolean => spentFor(budget) !== null
