import { BluechipApiClient } from "../lib/api/client.ts"

/** Your gas setting: who pays your trades' gas, and this month's sponsored gas. */
export const gasSettingAtom = BluechipApiClient.query("gas", "setting", {})
