// How an override's value is typed in the console, and shown in its field to start from. Names and values in words
// are `lib/entitlementWords.ts`.
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"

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
