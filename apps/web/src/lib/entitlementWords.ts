// Entitlements in words: their names and their values, for the plan page, the audit log and the admin console.
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import { formatMoney } from "@bluechip/ui/lib/format"

/** Every entitlement, in the catalog's order. */
export const ENTITLEMENT_KEYS = Object.keys(ENTITLEMENTS) as ReadonlyArray<EntitlementKey>

/** An entitlement's name: "Agents", "Sponsored gas a month", "Telegram". */
export const entitlementLabel = (key: EntitlementKey): string => {
  const { noun, period } = ENTITLEMENTS[key]
  // bluechip's name stays lowercase, even first.
  const name = noun.startsWith("bluechip") ? noun : noun[0]!.toUpperCase() + noun.slice(1)
  return period === null ? name : `${name} a ${period}`
}

// The members of a set in words: the gas settings' payers say who pays.
const MEMBER_WORDS: Readonly<Record<string, string>> = { sponsored: "sponsored", usdc: "your cash" }

/** A value as people read it: "On", "$5.00", "15 minutes", "90 days", "0.30%", "sponsored, your cash", "10". */
export const entitlementValueText = (key: EntitlementKey, value: EntitlementValue): string => {
  if (typeof value === "boolean") return value ? "On" : "Off"
  if (typeof value === "string") return value
  if (typeof value !== "number") return value.map((member) => MEMBER_WORDS[member] ?? member).join(", ")
  switch (ENTITLEMENTS[key].unit) {
    case "usd":
      return formatMoney(value)
    case "seconds":
      return value % 60 === 0 ? `${value / 60} minutes` : `${value} seconds`
    case "days":
      return `${value} days`
    case "bps":
      return `${(value / 100).toFixed(2)}%`
    default:
      return String(value)
  }
}
