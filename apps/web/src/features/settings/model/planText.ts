// Your plan in words for the plan page: what it includes beyond what it counts (the usage list says that), and what
// bluechip changed for you alone.
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import { formatDate } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { entitlementValueText } from "../../../lib/entitlementWords.ts"

type Counted = {
  [K in EntitlementKey]: (typeof ENTITLEMENTS)[K]["kind"] extends "meter" ? never : K
}[EntitlementKey]

const counted = (value: EntitlementValue, one: string, many: string): string | null =>
  typeof value === "number" ? `${value.toLocaleString("en-US")} ${value === 1 ? one : many}` : null

const minutes = (value: EntitlementValue): string | null => {
  if (typeof value !== "number") return null
  const whole = Math.round(value / 60)
  if (whole === 60) return "hour"
  return whole === 1 ? "minute" : `${whole} minutes`
}

const GAS_PAYERS: Readonly<Record<string, string>> = { sponsored: "Sponsored gas", usdc: "gas from your cash" }

// Each entitlement the usage list doesn't show, as a line of what the plan includes; `null` leaves it out (a flag
// that's off, the request rate people never feel).
const MODELS: Readonly<Record<string, string>> = {
  small: "The assistant's quick model",
  standard: "The assistant's standard model",
  best: "The assistant's best model"
}

const INCLUDES: { readonly [K in Counted]: (value: EntitlementValue) => string | null } = {
  "trading.feeBps": (value) =>
    typeof value === "number" ? `A ${(value / 100).toFixed(2)}% bluechip fee on each trade` : null,
  "agents.max": (value) => counted(value, "agent", "agents"),
  "automations.maxActive": (value) => counted(value, "active automation", "active automations"),
  "automations.minInterval": (value) => {
    const every = minutes(value)
    return every === null ? null : `Automations as often as every ${every}`
  },
  "gas.modes": (value) => {
    if (!Array.isArray(value) || value.length === 0) return null
    const payers = value.map((payer) => GAS_PAYERS[payer] ?? payer).join(", or ")
    return payers[0]!.toUpperCase() + payers.slice(1)
  },
  "memory.maxItems": (value) => counted(value, "memory", "memories"),
  "channels.telegram": (value) => value === true ? "Telegram" : null,
  "history.chatRetentionDays": (value) =>
    typeof value !== "number"
      ? null
      : value >= 36_500
      ? "Chats kept as long as your account"
      : `Chats kept for ${value} days`,
  "assistant.model": (value) => typeof value === "string" ? MODELS[value] ?? null : null,
  "rate.class": () => null
}

/** What your plan includes beyond what it counts, as resolved for you: "3 agents", "Telegram". */
export const planIncludes = (usage: PlanUsage): ReadonlyArray<string> =>
  (Object.keys(INCLUDES) as ReadonlyArray<Counted>).flatMap((key) => {
    const value = usage.entitlements[key]
    const line = value === undefined ? null : INCLUDES[key](value)
    return line === null ? [] : [line]
  })

/**
 * What bluechip changed for you alone, one sentence per override: "bluechip set your agents to 5 until Tue 1 Mar."
 * `undefined` when nothing is.
 */
export const overridesNote = (usage: PlanUsage, timeZone: string): string | undefined => {
  if (usage.overrides.length === 0) return undefined
  return usage.overrides.map((override) => {
    const { noun, period } = ENTITLEMENTS[override.key]
    const until = override.until === null ?
      "" :
      ` until ${formatDate(DateTime.toDateUtc(override.until), { timeZone, time: false })}`
    if (typeof override.value === "boolean") {
      return `bluechip turned ${noun} ${override.value ? "on" : "off"} for you${until}.`
    }
    const amount = entitlementValueText(override.key, override.value)
    return `bluechip set your ${noun} to ${amount}${period === null ? "" : ` a ${period}`}${until}.`
  }).join(" ")
}
