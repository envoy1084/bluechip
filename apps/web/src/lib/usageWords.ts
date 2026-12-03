// A plan's usage in words, for the usage page and the admin console: each meter's name, its limit, and when it starts
// again in the viewer's time.
import { ENTITLEMENTS, GUARDS } from "@bluechip/domain/plans/Entitlements"
import { METERS, type MeterUsage } from "@bluechip/domain/plans/Meters"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import type { UsageItem } from "@bluechip/ui/bluechip/usage-list"
import { formatMoney } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { yourDateTime, yourTime } from "./localTime.ts"

/** A plan's name as people read it: "Free". */
export const planLabel = (plan: PlanName): string => plan[0]!.toUpperCase() + plan.slice(1)

const METER_LABELS: Readonly<Record<MeterUsage["meter"], string>> = {
  "gas.sponsoredUsd": "Sponsored gas",
  "gas.usdcUsd": "Gas paid from your cash",
  "automations.runs": "Automation runs",
  "intents.agent": "Agent trades",
  "sessions.installs": "Agent locks and renewals",
  "assistant.usd": "Assistant spending today",
  "assistant.usdMonth": "Assistant spending this month",
  exports: "Exports"
}

/**
 * Every meter as the usage list shows it. A daily meter resets at a time ("05:30 your time"), a monthly one on a day
 * ("Tue 1 Dec, 05:30 your time"); a meter with no limit counts by the month. A meter the plan sets no limit for
 * (Free's month of assistant) is left out. Your own page leaves out the meters of guards (`guards: false`), which no
 * plan offers; the admin console shows them.
 */
export const usageItems = (
  usage: PlanUsage,
  timeZone: string,
  { guards = true }: { readonly guards?: boolean } = {}
): ReadonlyArray<UsageItem> =>
  usage.meters.filter((meter) => {
    const { limit } = METERS[meter.meter]
    if (limit !== null && meter.limit === null) return false
    return guards || limit === null || !GUARDS.has(limit)
  }).map((meter) => {
    const { limit, unit } = METERS[meter.meter]
    const period = limit === null ? "month" : ENTITLEMENTS[limit].period ?? "month"
    const resetsAt = DateTime.toDateUtc(meter.resetsAt)
    return {
      id: meter.meter,
      label: METER_LABELS[meter.meter],
      used: meter.used,
      limit: meter.limit,
      period,
      resetsAt: period === "day" ? yourTime(resetsAt, timeZone) : yourDateTime(resetsAt, timeZone),
      ...(unit === "usd" ? { format: (value: number) => formatMoney(value) } : {})
    }
  })
