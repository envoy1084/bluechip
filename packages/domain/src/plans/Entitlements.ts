/**
 * What a plan allows, as a catalog like the policies': each entitlement a key with its kind, its unit, its period (for
 * a meter) and its value on each plan (`free`, `plus`, `pro`). Features ask the server's `Entitlements` service by key; nothing
 * elsewhere hard-codes a limit.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"

/**
 * How an entitlement is checked: a number of things at once (`count`), an amount used in a period (`meter`), a length
 * of time (`duration`, seconds), the options allowed (`set`), a feature on or off (`flag`), a class by name, or a rate
 * charged (`rate`, basis points).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const EntitlementKind = Schema.Literals(["count", "meter", "duration", "set", "flag", "name", "rate"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type EntitlementKind = typeof EntitlementKind.Type

/**
 * The period a meter counts over: the UTC day or the UTC month.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Period = Schema.Literals(["day", "month"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Period = typeof Period.Type

/**
 * An entitlement's value: a number (counts, meters in their unit, durations in seconds), the options of a set, a
 * flag, or a name.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const EntitlementValue = Schema.Union([
  Schema.Number,
  Schema.Boolean,
  Schema.Array(Schema.String),
  Schema.String
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type EntitlementValue = typeof EntitlementValue.Type

/**
 * An entitlement of the catalog: its kind, the unit its number is in, the period it counts over (meters), what it
 * limits in words, and its value on each plan.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Entitlement {
  readonly kind: EntitlementKind
  readonly unit:
    | "agents"
    | "automations"
    | "runs"
    | "intents"
    | "usd"
    | "installs"
    | "memories"
    | "exports"
    | "seconds"
    | "days"
    | "bps"
    | null
  readonly period: Period | null
  /** What it limits, as a noun phrase: "automation runs", "sponsored gas". */
  readonly noun: string
  readonly free: EntitlementValue
  readonly plus: EntitlementValue
  readonly pro: EntitlementValue
}

/**
 * Every entitlement, by key.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ENTITLEMENTS = {
  "trading.feeBps": { kind: "rate", unit: "bps", period: null, noun: "bluechip fee", free: 30, plus: 15, pro: 5 },
  "agents.max": { kind: "count", unit: "agents", period: null, noun: "agents", free: 2, plus: 5, pro: 20 },
  "automations.maxActive": {
    kind: "count",
    unit: "automations",
    period: null,
    noun: "active automations",
    free: 5,
    plus: 25,
    pro: 100
  },
  "automations.runsPerDay": {
    kind: "meter",
    unit: "runs",
    period: "day",
    noun: "automation runs",
    free: 24,
    plus: 200,
    pro: 1_000
  },
  "automations.minInterval": {
    kind: "duration",
    unit: "seconds",
    period: null,
    noun: "time between runs",
    free: 60 * 60,
    plus: 5 * 60,
    pro: 60
  },
  "intents.agentPerDay": {
    kind: "meter",
    unit: "intents",
    period: "day",
    noun: "agent trades",
    free: 500,
    plus: 500,
    pro: 500
  },
  "gas.sponsoredUsdPerMonth": {
    kind: "meter",
    unit: "usd",
    period: "month",
    noun: "sponsored gas",
    free: 1,
    plus: 5,
    pro: 15
  },
  "gas.modes": {
    kind: "set",
    unit: null,
    period: null,
    noun: "gas settings",
    free: ["sponsored", "usdc"],
    plus: ["sponsored", "usdc"],
    pro: ["sponsored", "usdc"]
  },
  "sessions.installsPerMonth": {
    kind: "meter",
    unit: "installs",
    period: "month",
    noun: "agent locks and renewals",
    free: 20,
    plus: 60,
    pro: 200
  },
  // A day's ceiling under the month's budget, so a month isn't spent in a day or two (Free's day is its budget).
  "assistant.usdPerDay": {
    kind: "meter",
    unit: "usd",
    period: "day",
    noun: "assistant spending",
    free: 0.05,
    plus: 1,
    pro: 2
  },
  // Free has no month: its day is its budget (`false`, no limit), so a burst can't spend weeks at once.
  "assistant.usdPerMonth": {
    kind: "meter",
    unit: "usd",
    period: "month",
    noun: "assistant spending",
    free: false,
    plus: 10,
    pro: 20
  },
  "assistant.model": {
    kind: "name",
    unit: null,
    period: null,
    noun: "assistant model",
    free: "small",
    plus: "standard",
    pro: "standard"
  },
  "memory.maxItems": {
    kind: "count",
    unit: "memories",
    period: null,
    noun: "memories",
    free: 100,
    plus: 500,
    pro: 2_000
  },
  "channels.telegram": { kind: "flag", unit: null, period: null, noun: "Telegram", free: true, plus: true, pro: true },
  "exports.perMonth": { kind: "meter", unit: "exports", period: "month", noun: "exports", free: 2, plus: 20, pro: 100 },
  // Pro keeps chats a century: as long as the account is.
  "history.chatRetentionDays": {
    kind: "duration",
    unit: "days",
    period: null,
    noun: "chat history",
    free: 90,
    plus: 365,
    pro: 36_500
  },
  "rate.class": {
    kind: "name",
    unit: null,
    period: null,
    noun: "request rate",
    free: "standard",
    plus: "standard",
    pro: "standard"
  }
} as const satisfies Readonly<Record<string, Entitlement>>

/**
 * An entitlement's key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const EntitlementKey = Schema.Literals(
  Object.keys(ENTITLEMENTS) as ReadonlyArray<keyof typeof ENTITLEMENTS> as [
    keyof typeof ENTITLEMENTS,
    ...Array<keyof typeof ENTITLEMENTS>
  ]
)

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type EntitlementKey = typeof EntitlementKey.Type

/**
 * The catalog's entitlement for `key`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const entitlementOf = (key: EntitlementKey): Entitlement => ENTITLEMENTS[key]

/**
 * Guards: limits the same on every plan, there against abuse rather than offered. They're enforced like any other
 * (and admins see them), but a plan's page, the pricing page and its comparison leave them out.
 *
 * **Example** (Agent trades a day are a guard)
 *
 * ```ts import.meta.vitest
 * import { GUARDS } from "@bluechip/domain/plans/Entitlements"
 *
 * GUARDS.has("intents.agentPerDay") // => true
 * GUARDS.has("agents.max") // => false
 * ```
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GUARDS: ReadonlySet<EntitlementKey> = new Set<EntitlementKey>(["intents.agentPerDay", "rate.class"])
