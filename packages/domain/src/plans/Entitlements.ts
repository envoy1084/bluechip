/**
 * What a plan allows, as a catalog like the policies': each entitlement a key with its kind, its unit, its period (for
 * a meter) and its value on the `free` plan. Features ask the server's `Entitlements` service by key; nothing
 * elsewhere hard-codes a limit.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"

/**
 * How an entitlement is checked: a number of things at once (`count`), an amount used in a period (`meter`), a length
 * of time (`duration`, seconds), the options allowed (`set`), a feature on or off (`flag`), or a class by name.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const EntitlementKind = Schema.Literals(["count", "meter", "duration", "set", "flag", "name"])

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
 * limits in words, and its value on the `free` plan.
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
    | "turns"
    | "memories"
    | "exports"
    | "seconds"
    | "days"
    | null
  readonly period: Period | null
  /** What it limits, as a noun phrase: "automation runs", "sponsored gas". */
  readonly noun: string
  readonly free: EntitlementValue
}

/**
 * Every entitlement, by key.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ENTITLEMENTS = {
  "agents.max": { kind: "count", unit: "agents", period: null, noun: "agents", free: 3 },
  "automations.maxActive": { kind: "count", unit: "automations", period: null, noun: "active automations", free: 10 },
  "automations.runsPerDay": { kind: "meter", unit: "runs", period: "day", noun: "automation runs", free: 50 },
  "automations.minInterval": {
    kind: "duration",
    unit: "seconds",
    period: null,
    noun: "time between runs",
    free: 15 * 60
  },
  "intents.agentPerDay": { kind: "meter", unit: "intents", period: "day", noun: "agent trades", free: 100 },
  "gas.sponsoredUsdPerMonth": { kind: "meter", unit: "usd", period: "month", noun: "sponsored gas", free: 2 },
  "gas.modes": { kind: "set", unit: null, period: null, noun: "gas settings", free: ["sponsored", "usdc"] },
  "sessions.installsPerMonth": {
    kind: "meter",
    unit: "installs",
    period: "month",
    noun: "agent locks and renewals",
    free: 20
  },
  "assistant.usdPerDay": { kind: "meter", unit: "usd", period: "day", noun: "assistant spending", free: 1 },
  "assistant.turnsPerDay": { kind: "meter", unit: "turns", period: "day", noun: "assistant replies", free: 100 },
  "memory.maxItems": { kind: "count", unit: "memories", period: null, noun: "memories", free: 500 },
  "channels.telegram": { kind: "flag", unit: null, period: null, noun: "Telegram", free: true },
  "exports.perMonth": { kind: "meter", unit: "exports", period: "month", noun: "exports", free: 5 },
  "history.chatRetentionDays": { kind: "duration", unit: "days", period: null, noun: "chat history", free: 90 },
  "rate.class": { kind: "name", unit: null, period: null, noun: "request rate", free: "standard" }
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
