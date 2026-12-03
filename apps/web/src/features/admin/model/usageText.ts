// A user's plan in words for the console: what their plan includes beyond what's counted. Their usage is worded as the
// usage page words it (`lib/usageWords.ts`).
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import type { PlanUsage } from "@bluechip/domain/plans/Usage"
import { ENTITLEMENT_KEYS, entitlementLabel, entitlementValueText } from "../../../lib/entitlementWords.ts"

/** What the plan includes beyond its meters, as resolved for the user: "Agents: 3", "Telegram: On". */
export const planIncludes = (usage: PlanUsage): ReadonlyArray<string> =>
  ENTITLEMENT_KEYS
    .filter((key) => ENTITLEMENTS[key].kind !== "meter" && key in usage.entitlements)
    .map((key) => `${entitlementLabel(key)}: ${entitlementValueText(key, usage.entitlements[key])}`)
