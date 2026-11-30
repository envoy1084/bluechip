import { accountReactivityKey, BluechipApiClient, liveReactivityKey, planReactivityKey } from "../lib/api/client.ts"

/** Your gas setting: who pays your trades' gas, and this month's sponsored gas; refetched when it or the plan changes. */
export const gasSettingAtom = BluechipApiClient.query("gas", "setting", {
  reactivityKeys: [planReactivityKey, accountReactivityKey, liveReactivityKey]
})
