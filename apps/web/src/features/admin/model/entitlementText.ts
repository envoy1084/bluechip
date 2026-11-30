// Entitlements in words for the console: their names, their values, and how an override's value is typed in.
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import { formatMoney } from "@bluechip/ui/lib/format"

/** Every entitlement, in the catalog's order. */
export const ENTITLEMENT_KEYS = Object.keys(ENTITLEMENTS) as ReadonlyArray<EntitlementKey>

/** An entitlement's name: "Agents", "Sponsored gas a month", "Telegram". */
export const entitlementLabel = (key: EntitlementKey): string => {
  const { noun, period } = ENTITLEMENTS[key]
  const name = noun[0]!.toUpperCase() + noun.slice(1)
  return period === null ? name : `${name} a ${period}`
}

/** A value as people read it: "On", "$5.00", "15 minutes", "90 days", "sponsored, usdc", "10". */
export const entitlementValueText = (key: EntitlementKey, value: EntitlementValue): string => {
  if (typeof value === "boolean") return value ? "On" : "Off"
  if (typeof value === "string") return value
  if (typeof value !== "number") return value.join(", ")
  switch (ENTITLEMENTS[key].unit) {
    case "usd":
      return formatMoney(value)
    case "seconds":
      return value % 60 === 0 ? `${value / 60} minutes` : `${value} seconds`
    case "days":
      return `${value} days`
    default:
      return String(value)
  }
}

/** How an override's value is typed in: a number in a unit, on or off, a list, or a name. */
export type ValueInput =
  | { readonly _tag: "Number"; readonly unit: string; readonly decimals: boolean }
  | { readonly _tag: "Flag" }
  | { readonly _tag: "List" }
  | { readonly _tag: "Name" }

export const valueInput = (key: EntitlementKey): ValueInput => {
  const entitlement = ENTITLEMENTS[key]
  switch (entitlement.kind) {
    case "flag":
      return { _tag: "Flag" }
    case "set":
      return { _tag: "List" }
    case "name":
      return { _tag: "Name" }
    default:
      switch (entitlement.unit) {
        case "usd":
          return { _tag: "Number", unit: "dollars", decimals: true }
        case "seconds":
          return { _tag: "Number", unit: "minutes", decimals: false }
        case "days":
          return { _tag: "Number", unit: "days", decimals: false }
        default:
          return { _tag: "Number", unit: entitlement.unit ?? "", decimals: false }
      }
  }
}

/** A value as the form shows it to start from: minutes for durations in seconds, lists joined, flags as on/off. */
export const valueAsInput = (key: EntitlementKey, value: EntitlementValue): string => {
  if (typeof value === "boolean") return value ? "on" : "off"
  if (Array.isArray(value)) return value.join(", ")
  if (typeof value === "number" && ENTITLEMENTS[key].unit === "seconds") return String(value / 60)
  return String(value)
}
