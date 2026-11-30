// A user's plan and usage in words for the console: what their plan includes beyond what's counted, and each meter
// with its limit and when it starts again.
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { METERS, type MeterUsage } from "@bluechip/domain/plans/Meters"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import type { UsageItem } from "@bluechip/ui/bluechip/usage-list"
import { formatDate, formatMoney } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { ENTITLEMENT_KEYS, entitlementValueText } from "./entitlementText.ts"

/** A plan's name as people read it: "Free". */
export const planLabel = (plan: PlanName): string => plan[0]!.toUpperCase() + plan.slice(1)

const METER_LABELS: Readonly<Record<MeterUsage["meter"], string>> = {
  "gas.sponsoredUsd": "Sponsored gas",
  "gas.usdcUsd": "Gas paid in USDC",
  "automations.runs": "Automation runs",
  "intents.agent": "Agent trades",
  "sessions.installs": "Agent locks and renewals",
  "assistant.usd": "Assistant spending",
  "assistant.turns": "Assistant replies",
  exports: "Exports"
}

/** Every meter as the usage list shows it, its reset in the viewer's time: "Tue 1 Dec, 00:00". */
export const usageItems = (usage: PlanUsage, timeZone: string): ReadonlyArray<UsageItem> =>
  usage.meters.map((meter) => {
    const { limit, unit } = METERS[meter.meter]
    return {
      id: meter.meter,
      label: METER_LABELS[meter.meter],
      used: meter.used,
      limit: meter.limit,
      period: limit === null ? "month" : ENTITLEMENTS[limit].period ?? "month",
      resetsAt: formatDate(DateTime.toDateUtc(meter.resetsAt), { timeZone }),
      ...(unit === "usd" ? { format: (value: number) => formatMoney(value) } : {})
    }
  })

/** What the plan includes beyond its meters, as resolved for the user: "Agents: 3", "Telegram: On". */
export const planIncludes = (usage: PlanUsage): ReadonlyArray<string> =>
  ENTITLEMENT_KEYS
    .filter((key) => ENTITLEMENTS[key].kind !== "meter" && key in usage.entitlements)
    .map((key) => {
      const noun = ENTITLEMENTS[key].noun
      return `${noun[0]!.toUpperCase()}${noun.slice(1)}: ${entitlementValueText(key, usage.entitlements[key])}`
    })
